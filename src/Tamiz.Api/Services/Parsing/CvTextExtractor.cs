using System.Text;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using Microsoft.Extensions.Options;
using Tamiz.Api.Common.Text;
using Tamiz.Api.Domain.Enums;
using UglyToad.PdfPig;
using UglyToad.PdfPig.DocumentLayoutAnalysis.TextExtractor;

namespace Tamiz.Api.Services.Parsing;

public interface ICvTextExtractor
{
    ExtractedCvResult ExtractFromFile(byte[] content, string safeFileName);
    ExtractedCvResult ExtractFromPlainText(string rawText);
}

public sealed class CvTextExtractor(IOptions<CvProcessingOptions> options) : ICvTextExtractor
{
    private static readonly UTF8Encoding StrictUtf8 = new(
        encoderShouldEmitUTF8Identifier: false,
        throwOnInvalidBytes: true);

    private readonly CvProcessingOptions _options = options.Value;

    public ExtractedCvResult ExtractFromFile(byte[] content, string safeFileName)
    {
        var format = FileSignatureValidator.DetectAndValidate(content, safeFileName, _options);
        var warnings = new List<FormatWarning>();

        string rawText;
        int? pageCount = null;

        switch (format)
        {
            case CvSourceFormat.Pdf:
                (rawText, pageCount) = ExtractPdf(content, warnings);
                break;

            case CvSourceFormat.Docx:
                rawText = ExtractDocx(content, warnings);
                break;

            case CvSourceFormat.PlainText:
                rawText = StrictUtf8.GetString(content);
                break;

            default:
                throw new InvalidDocumentException("UNSUPPORTED_FORMAT", "Formato no soportado.");
        }

        return BuildResult(format, rawText, pageCount, warnings);
    }

    public ExtractedCvResult ExtractFromPlainText(string rawText)
    {
        var warnings = new List<FormatWarning>();
        return BuildResult(CvSourceFormat.PlainText, rawText, pageCount: null, warnings);
    }

    private (string Text, int PageCount) ExtractPdf(byte[] content, List<FormatWarning> warnings)
    {
        using var stream = new MemoryStream(content, writable: false);
        PdfDocument document;

        try
        {
            document = PdfDocument.Open(stream);
        }
        catch (Exception ex) when (ex is not InvalidDocumentException)
        {
            if (ex.GetType().Name.Contains("Encrypted", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidDocumentException(
                    "ENCRYPTED_PDF",
                    "El PDF está protegido con contraseña. Subí una versión sin cifrado.");
            }

            throw new InvalidDocumentException(
                "CORRUPT_PDF",
                "No se pudo leer el archivo PDF; puede estar dañado o tener un formato no estándar.");
        }

        using (document)
        {
            var pageCount = document.NumberOfPages;
            if (pageCount == 0)
            {
                throw new InvalidDocumentException("EMPTY_PDF", "El PDF no contiene páginas.");
            }

            if (pageCount > _options.MaxPages)
            {
                throw new InvalidDocumentException(
                    "TOO_MANY_PAGES",
                    $"El PDF tiene {pageCount} páginas y el máximo permitido es {_options.MaxPages}.");
            }

            if (pageCount > 3)
            {
                warnings.Add(new FormatWarning(
                    "LONG_DOCUMENT",
                    $"El CV tiene {pageCount} páginas. Para la mayoría de los roles conviene resumirlo en 1–2 páginas.",
                    "info"));
            }

            var sb = new StringBuilder();
            var hasImages = false;

            try
            {
                foreach (var page in document.GetPages())
                {
                    if (!hasImages && page.GetImages().Any())
                    {
                        hasImages = true;
                    }

                    var pageText = ContentOrderTextExtractor.GetText(page);
                    if (!string.IsNullOrWhiteSpace(pageText))
                    {
                        sb.AppendLine(pageText);
                        sb.AppendLine();
                    }

                    if (sb.Length > _options.MaxExtractedChars + 5_000)
                    {
                        throw new InvalidDocumentException(
                            "TEXT_TOO_LONG",
                            $"El texto extraído excede el límite permitido de {_options.MaxExtractedChars} caracteres.");
                    }
                }
            }
            catch (InvalidDocumentException)
            {
                throw;
            }
            catch (Exception)
            {
                throw new InvalidDocumentException(
                    "CORRUPT_PDF",
                    "Ocurrió un error al extraer el texto de una o más páginas del PDF.");
            }

            if (hasImages)
            {
                warnings.Add(new FormatWarning(
                    "IMAGES_DETECTED",
                    "Se detectaron imágenes incrustadas en el PDF. El texto dentro de imágenes o iconos no es legible por la mayoría de los ATS.",
                    "warning"));
            }

            return (sb.ToString(), pageCount);
        }
    }

    private string ExtractDocx(byte[] content, List<FormatWarning> warnings)
    {
        using var stream = new MemoryStream(content, writable: false);
        WordprocessingDocument document;

        try
        {
            document = WordprocessingDocument.Open(stream, isEditable: false);
        }
        catch (Exception)
        {
            throw new InvalidDocumentException(
                "CORRUPT_DOCX",
                "No se pudo abrir el documento DOCX.");
        }

        using (document)
        {
            var mainPart = document.MainDocumentPart;
            var body = mainPart?.Document?.Body;
            if (mainPart is null || body is null)
            {
                throw new InvalidDocumentException(
                    "EMPTY_DOCX",
                    "El documento DOCX no contiene cuerpo de texto.");
            }

            if (body.Descendants<Table>().Any())
            {
                warnings.Add(new FormatWarning(
                    "TABLES_DETECTED",
                    "El DOCX usa tablas. Algunos ATS antiguos alteran el orden de lectura en diseños basados en tablas o columnas.",
                    "warning"));
            }

            var sb = new StringBuilder();
            AppendContainerText(body, sb, _options.MaxExtractedChars + 5_000);

            var headerFooterBuilder = new StringBuilder();
            foreach (var headerPart in mainPart.HeaderParts)
            {
                if (headerPart.Header is not null)
                {
                    AppendContainerText(headerPart.Header, headerFooterBuilder, _options.MaxExtractedChars + 5_000);
                }
            }

            foreach (var footerPart in mainPart.FooterParts)
            {
                if (footerPart.Footer is not null)
                {
                    AppendContainerText(footerPart.Footer, headerFooterBuilder, _options.MaxExtractedChars + 5_000);
                }
            }

            if (headerFooterBuilder.Length > 0)
            {
                warnings.Add(new FormatWarning(
                    "HEADER_OR_FOOTER_TEXT",
                    "Se detectó texto en encabezados o pies de página. Muchos ATS omiten esa zona, por lo que conviene mover datos clave al cuerpo principal.",
                    "warning"));

                sb.AppendLine();
                sb.Append(headerFooterBuilder);
            }

            return sb.ToString();
        }
    }

    private static void AppendContainerText(OpenXmlElement container, StringBuilder sb, int hardLimit)
    {
        foreach (var paragraph in container.Descendants<Paragraph>())
        {
            foreach (var element in paragraph.Descendants())
            {
                switch (element)
                {
                    case Text text:
                        sb.Append(text.Text);
                        break;
                    case TabChar:
                        sb.Append('\t');
                        break;
                    case Break:
                        sb.Append('\n');
                        break;
                }
            }

            sb.AppendLine();

            if (sb.Length > hardLimit)
            {
                throw new InvalidDocumentException(
                    "TEXT_TOO_LONG",
                    "El texto extraído del documento excede el límite permitido.");
            }
        }
    }

    private ExtractedCvResult BuildResult(
        CvSourceFormat format,
        string rawText,
        int? pageCount,
        List<FormatWarning> warnings)
    {
        var normalized = TextNormalizer.Normalize(rawText);

        if (normalized.RemovedInvisibleChars)
        {
            warnings.Add(new FormatWarning(
                "INVISIBLE_CHARS_REMOVED",
                "Se eliminaron caracteres invisibles o de control del documento durante la normalización.",
                "info"));
        }

        if (normalized.Text.Length > _options.MaxExtractedChars)
        {
            throw new InvalidDocumentException(
                "TEXT_TOO_LONG",
                $"El texto extraído ({normalized.Text.Length} caracteres) excede el límite máximo de {_options.MaxExtractedChars}.");
        }

        var alnumCount = TextNormalizer.CountAlphanumericChars(normalized.Text);
        if (alnumCount < _options.MinAlphanumericChars)
        {
            var code = format == CvSourceFormat.Pdf ? "EMPTY_OR_SCANNED_PDF" : "INSUFFICIENT_TEXT";
            var message = format == CvSourceFormat.Pdf
                ? "No se pudo extraer texto suficiente del PDF. Parece ser un archivo escaneado como imagen (este MVP no incluye OCR)."
                : "El documento no contiene texto suficiente para analizar.";

            var critical = new FormatWarning(code, message, "critical");
            warnings.Add(critical);
            throw new InvalidDocumentException(code, message, warnings);
        }

        if (alnumCount < 200)
        {
            warnings.Add(new FormatWarning(
                "LOW_TEXT_CONTENT",
                "El CV tiene muy poco texto legible; verificá que no falten secciones exportadas como imagen.",
                "warning"));
        }

        var replacementCount = normalized.Text.Count(c => c == '\uFFFD');
        if (replacementCount > 0 && replacementCount / (double)normalized.Text.Length > 0.01)
        {
            warnings.Add(new FormatWarning(
                "ENCODING_ARTIFACTS",
                "Se detectaron caracteres corruptos o símbolos de reemplazo. Conviene reexportar el archivo con fuentes estándar.",
                "warning"));
        }

        var hash = ContentHasher.Sha256Hex(TextNormalizer.NormalizeForHash(normalized.Text));

        return new ExtractedCvResult(format, normalized.Text, hash, pageCount, warnings);
    }
}