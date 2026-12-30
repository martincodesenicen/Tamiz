using System.IO.Compression;
using System.Text;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using Microsoft.Extensions.Options;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Services.Parsing;

namespace Tamiz.Tests.Parsing;

public sealed class CvTextExtractorTests
{
    private readonly CvTextExtractor _extractor = new(Options.Create(new CvProcessingOptions()));

    [Fact]
    public void ExtractFromFile_ValidPdf_ExtractsTextAndPageCount()
    {
        var pdfBytes = BuildMinimalPdf("Desarrollador Backend C# ASP.NET Core PostgreSQL Docker");
        var result = _extractor.ExtractFromFile(pdfBytes, "cv.pdf");

        Assert.Equal(CvSourceFormat.Pdf, result.SourceFormat);
        Assert.Equal(1, result.PageCount);
        Assert.Contains("ASP.NET Core", result.ExtractedText);
        Assert.Equal(64, result.ContentHash.Length);
    }

    [Fact]
    public void ExtractFromFile_BlankPdf_ThrowsScannedPdfWarning()
    {
        var pdfBytes = BuildMinimalPdf(text: null);

        var ex = Assert.Throws<InvalidDocumentException>(() =>
            _extractor.ExtractFromFile(pdfBytes, "escaneado.pdf"));

        Assert.Equal("EMPTY_OR_SCANNED_PDF", ex.ErrorCode);
        Assert.Contains(ex.Warnings, w => w.Code == "EMPTY_OR_SCANNED_PDF" && w.Severity == "critical");
    }

    [Fact]
    public void ExtractFromFile_FakePdfWithPlainText_RejectsMagicBytes()
    {
        var fakeBytes = Encoding.UTF8.GetBytes("Esto no es un PDF real pero tiene extension .pdf");

        var ex = Assert.Throws<InvalidDocumentException>(() =>
            _extractor.ExtractFromFile(fakeBytes, "falso.pdf"));

        Assert.Equal("INVALID_FILE_SIGNATURE", ex.ErrorCode);
    }

    [Fact]
    public void ExtractFromFile_GenericZipRenamedToDocx_RejectsMissingDocxParts()
    {
        using var ms = new MemoryStream();
        using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            var entry = zip.CreateEntry("hola.txt");
            using var writer = new StreamWriter(entry.Open());
            writer.Write("archivo cualquiera");
        }

        var ex = Assert.Throws<InvalidDocumentException>(() =>
            _extractor.ExtractFromFile(ms.ToArray(), "trucho.docx"));

        Assert.Equal("INVALID_DOCX_STRUCTURE", ex.ErrorCode);
    }

    [Fact]
    public void ExtractFromFile_DocxWithTableAndHeader_ExtractsTextAndEmitsWarnings()
    {
        var docxBytes = BuildDocx(
            bodyText: "Experiencia: APIs REST con C#, ASP.NET Core, Entity Framework Core y PostgreSQL.",
            includeTable: true,
            headerText: "Backend Developer");

        var result = _extractor.ExtractFromFile(docxBytes, "cv.docx");

        Assert.Equal(CvSourceFormat.Docx, result.SourceFormat);
        Assert.Null(result.PageCount);
        Assert.Contains("PostgreSQL", result.ExtractedText);
        Assert.Contains("Backend Developer", result.ExtractedText);
        Assert.Contains(result.Warnings, w => w.Code == "TABLES_DETECTED");
        Assert.Contains(result.Warnings, w => w.Code == "HEADER_OR_FOOTER_TEXT");
    }

    [Fact]
    public void ExtractFromFile_BinaryTxtWithNullByte_IsRejected()
    {
        var binary = new byte[] { 0x41, 0x00, 0x42, 0x43 };

        var ex = Assert.Throws<InvalidDocumentException>(() =>
            _extractor.ExtractFromFile(binary, "malicioso.txt"));

        Assert.Equal("INVALID_TEXT_FILE", ex.ErrorCode);
    }

    [Fact]
    public void ExtractFromFile_ExceedingMaxBytes_IsRejected()
    {
        var smallExtractor = new CvTextExtractor(Options.Create(new CvProcessingOptions
        {
            MaxFileSizeBytes = 65_536
        }));

        var oversized = new byte[65_537];
        var ex = Assert.Throws<InvalidDocumentException>(() =>
            smallExtractor.ExtractFromFile(oversized, "grande.txt"));

        Assert.Equal("FILE_TOO_LARGE", ex.ErrorCode);
    }

    private static byte[] BuildMinimalPdf(string? text)
    {
        var streamContent = string.IsNullOrEmpty(text)
            ? string.Empty
            : $"BT /F1 12 Tf 72 720 Td ({text}) Tj ET\n";
        var streamLength = Encoding.ASCII.GetByteCount(streamContent);

        var objects = new[]
        {
            "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
            "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
            "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
            $"4 0 obj\n<< /Length {streamLength} >>\nstream\n{streamContent}endstream\nendobj\n",
            "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
        };

        var sb = new StringBuilder();
        sb.Append("%PDF-1.4\n");

        var offsets = new int[objects.Length + 1];
        for (var i = 0; i < objects.Length; i++)
        {
            offsets[i + 1] = Encoding.ASCII.GetByteCount(sb.ToString());
            sb.Append(objects[i]);
        }

        var xrefOffset = Encoding.ASCII.GetByteCount(sb.ToString());
        sb.Append($"xref\n0 {objects.Length + 1}\n");
        sb.Append("0000000000 65535 f \n");
        for (var i = 1; i <= objects.Length; i++)
        {
            sb.Append($"{offsets[i]:D10} 00000 n \n");
        }

        sb.Append("trailer\n");
        sb.Append($"<< /Size {objects.Length + 1} /Root 1 0 R >>\n");
        sb.Append("startxref\n");
        sb.Append($"{xrefOffset}\n");
        sb.Append("%%EOF\n");

        return Encoding.ASCII.GetBytes(sb.ToString());
    }

    private static byte[] BuildDocx(string bodyText, bool includeTable, string? headerText)
    {
        using var ms = new MemoryStream();
        using (var doc = WordprocessingDocument.Create(ms, WordprocessingDocumentType.Document, autoSave: true))
        {
            var mainPart = doc.AddMainDocumentPart();
            var body = new Body(
                new Paragraph(new Run(new Text(bodyText))));

            if (includeTable)
            {
                body.Append(new Table(
                    new TableRow(
                        new TableCell(new Paragraph(new Run(new Text("C# / .NET 10")))))));
            }

            if (!string.IsNullOrEmpty(headerText))
            {
                var headerPart = mainPart.AddNewPart<HeaderPart>();
                headerPart.Header = new Header(
                    new Paragraph(new Run(new Text(headerText))));
                headerPart.Header.Save();
            }

            mainPart.Document = new Document(body);
            mainPart.Document.Save();
        }

        return ms.ToArray();
    }
}