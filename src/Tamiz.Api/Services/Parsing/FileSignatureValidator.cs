using System.IO.Compression;
using System.Text;
using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Services.Parsing;

public static class FileSignatureValidator
{
    private static readonly byte[] PdfMagic = "%PDF-"u8.ToArray();
    private static readonly byte[] ZipMagic = [0x50, 0x4B, 0x03, 0x04];

    private static readonly UTF8Encoding StrictUtf8 = new(
        encoderShouldEmitUTF8Identifier: false,
        throwOnInvalidBytes: true);

    public static CvSourceFormat DetectAndValidate(
        byte[] content,
        string originalFileName,
        CvProcessingOptions options)
    {
        if (content.Length == 0)
        {
            throw new InvalidDocumentException("EMPTY_FILE", "El archivo enviado está vacío.");
        }

        if (content.Length > options.MaxFileSizeBytes)
        {
            throw new InvalidDocumentException(
                "FILE_TOO_LARGE",
                $"El archivo supera el tamaño máximo permitido de {options.MaxFileSizeBytes / (1024 * 1024)} MB.");
        }

        var extension = Path.GetExtension(originalFileName).ToLowerInvariant();

        return extension switch
        {
            ".pdf" => ValidatePdf(content),
            ".docx" => ValidateDocx(content, options),
            ".txt" => ValidatePlainText(content),
            _ => throw new InvalidDocumentException(
                "UNSUPPORTED_FORMAT",
                "Formato no soportado. Subí un archivo .pdf, .docx o .txt.")
        };
    }

    private static CvSourceFormat ValidatePdf(byte[] content)
    {
        if (content.Length < PdfMagic.Length || !content.AsSpan(0, PdfMagic.Length).SequenceEqual(PdfMagic))
        {
            throw new InvalidDocumentException(
                "INVALID_FILE_SIGNATURE",
                "El archivo no tiene una firma PDF válida.");
        }

        return CvSourceFormat.Pdf;
    }

    private static CvSourceFormat ValidateDocx(byte[] content, CvProcessingOptions options)
    {
        if (content.Length < ZipMagic.Length || !content.AsSpan(0, ZipMagic.Length).SequenceEqual(ZipMagic))
        {
            throw new InvalidDocumentException(
                "INVALID_FILE_SIGNATURE",
                "El archivo no tiene una firma DOCX válida.");
        }

        using var ms = new MemoryStream(content, writable: false);
        ZipArchive archive;

        try
        {
            archive = new ZipArchive(ms, ZipArchiveMode.Read, leaveOpen: false);
        }
        catch (InvalidDataException)
        {
            throw new InvalidDocumentException(
                "CORRUPT_DOCX",
                "El archivo DOCX está dañado o no es un paquete ZIP válido.");
        }

        using (archive)
        {
            if (archive.Entries.Count > options.MaxDocxEntries)
            {
                throw new InvalidDocumentException(
                    "DOCX_TOO_MANY_ENTRIES",
                    "El archivo DOCX contiene demasiados elementos internos.");
            }

            var hasContentTypes = false;
            var hasMainDocument = false;
            long totalActualBytes = 0;

            foreach (var entry in archive.Entries)
            {
                if (string.Equals(entry.FullName, "[Content_Types].xml", StringComparison.OrdinalIgnoreCase))
                {
                    hasContentTypes = true;
                }
                else if (string.Equals(entry.FullName, "word/document.xml", StringComparison.OrdinalIgnoreCase))
                {
                    hasMainDocument = true;
                }

                // Lee de forma acotada en vez de confiar en entry.Length (spoofeable en el directorio ZIP).
                totalActualBytes += MeasureEntryBounded(
                    entry,
                    options.MaxDocxEntryBytes,
                    options.MaxDocxUncompressedBytes - totalActualBytes);
            }

            if (!hasContentTypes || !hasMainDocument)
            {
                throw new InvalidDocumentException(
                    "INVALID_DOCX_STRUCTURE",
                    "El archivo no corresponde a un documento DOCX válido (faltan partes internas requeridas).");
            }
        }

        return CvSourceFormat.Docx;
    }

    private static CvSourceFormat ValidatePlainText(byte[] content)
    {
        if (content.AsSpan().IndexOf((byte)0) >= 0)
        {
            throw new InvalidDocumentException(
                "INVALID_TEXT_FILE",
                "El archivo .txt contiene bytes binarios no permitidos.");
        }

        try
        {
            _ = StrictUtf8.GetString(content);
        }
        catch (DecoderFallbackException)
        {
            throw new InvalidDocumentException(
                "INVALID_ENCODING",
                "El archivo .txt debe estar codificado en UTF-8 válido.");
        }

        return CvSourceFormat.PlainText;
    }

    private static long MeasureEntryBounded(
        ZipArchiveEntry entry,
        int maxEntryBytes,
        long remainingArchiveBytes)
    {
        if (remainingArchiveBytes < 0)
        {
            throw new InvalidDocumentException(
                "DOCX_ZIP_BOMB_DETECTED",
                "El tamaño descomprimido del DOCX excede el límite seguro permitido.");
        }

        using var stream = entry.Open();
        var buffer = new byte[8192];
        long entryTotal = 0;
        int read;

        while ((read = stream.Read(buffer, 0, buffer.Length)) > 0)
        {
            entryTotal += read;
            if (entryTotal > maxEntryBytes || entryTotal > remainingArchiveBytes)
            {
                throw new InvalidDocumentException(
                    "DOCX_ZIP_BOMB_DETECTED",
                    "El tamaño descomprimido del DOCX excede el límite seguro permitido.");
            }
        }

        return entryTotal;
    }
}