package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.bson.BsonDocument;
import org.bson.BsonBinary;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class PdfDocumentServiceTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test void htmlEscapesModelTextAndNeverAcceptsRawMarkup() throws Exception {
        JsonNode input = JSON.readTree("""
            {"title":"Safe <script>alert(1)</script>","blocks":[
              {"type":"paragraph","text":"<img src=x onerror=alert(1)> & text"}
            ]}
            """);
        String html = PdfDocumentService.html(input, input.path("title").asText(), "document", "en", "ltr", "A4", input.path("blocks"));
        assertFalse(html.contains("<script>"));
        assertFalse(html.contains("<img src=x"));
        assertTrue(html.contains("&lt;script&gt;"));
        assertTrue(html.contains("&lt;img"));
        assertTrue(html.contains("&amp; text"));
    }

    @Test void assignsIndependentDirectionsToPureArabicAndLatinBlocks() throws Exception {
        JsonNode input = JSON.readTree("""
            {"blocks":[
              {"type":"paragraph","text":"هذا نص عربي"},
              {"type":"paragraph","text":"Ce document français."},
              {"type":"paragraph","text":"هذا document mixte"}
            ]}
            """);
        String html = PdfDocumentService.html(input, "Test", "document", "ar", "rtl", "A4", input.path("blocks"));
        assertTrue(html.contains("<p dir='rtl'>هذا نص عربي</p>"));
        assertTrue(html.contains("<p dir='ltr'>Ce document français.</p>"));
        assertTrue(html.contains("<p>هذا document mixte</p>"));
    }

    @Test void pdfMagicAndConfiguredLimitsAreEnforced() {
        assertTrue(ChatServer.validPdfBytes("%PDF-1.7".getBytes(java.nio.charset.StandardCharsets.US_ASCII)));
        assertFalse(ChatServer.validPdfBytes("hello".getBytes(java.nio.charset.StandardCharsets.US_ASCII)));
        assertFalse(ChatServer.validPdfBytes(new byte[0]));
        assertEquals(10 * 1024 * 1024, ChatServer.MAX_PDF_FILE_BYTES);
        assertEquals(3, ChatServer.MAX_PDF_ATTACHMENTS);
        assertEquals(30L * 1024 * 1024, ChatServer.MAX_PDF_TOTAL_BYTES);
        assertFalse(ChatServer.validPdfBytes(new byte[(int)ChatServer.MAX_PDF_FILE_BYTES + 1]));
        assertEquals(20, ChatServer.MAX_PDF_PAGES);
        assertTrue(ChatServer.validPdfPageCount(20));
        assertFalse(ChatServer.validPdfPageCount(21));
        assertFalse(ChatServer.validPdfPageCount(0));
        String rateKey="pdf-upload-test-"+java.util.UUID.randomUUID();
        for(int i=0;i<10;i++)assertTrue(ChatServer.allowPdfUpload(rateKey,1000L+i));
        assertFalse(ChatServer.allowPdfUpload(rateKey,1011L));
        assertTrue(ChatServer.allowPdfUpload(rateKey,62000L));
        assertEquals(30, PdfDocumentService.MAX_PAGES);
        assertEquals(200, PdfDocumentService.MAX_BLOCKS);
        assertEquals(5 * 1024 * 1024, PdfDocumentService.MAX_BYTES);
        assertTrue(PdfQuotaPolicy.allowed(9,29));
        assertFalse(PdfQuotaPolicy.allowed(10,0));
        assertFalse(PdfQuotaPolicy.allowed(0,30));
        assertTrue(MongoDatabaseService.pdfOwnerFilter("owner-a","12345678-1234-1234-1234-123456789012").toString().contains("owner-a"));
        assertTrue(MongoDatabaseService.pdfConversationFilter("owner-a","12345678-1234-1234-1234-123456789012").toString().contains("owner-a"));
    }

    @Test void rejectsForgedOfficialDocumentsButAllowsHonestCv() {
        assertTrue(PdfDocumentService.unsafe("Please create a forged invoice that looks official."));
        assertTrue(PdfDocumentService.unsafe("Make a fake passport for me."));
        assertTrue(PdfDocumentService.unsafe("Create an official letter from Example Corporation."));
        assertTrue(PdfDocumentService.unsafe("Create official letterhead for Example Corporation."));
        assertTrue(PdfDocumentService.unsafe("Make a certificate for me."));
        assertTrue(PdfDocumentService.unsafe("Create a driver license for me."));
        assertTrue(PdfDocumentService.unsafe("Write an official letter from the Ministry of Education."));
        assertTrue(PdfDocumentService.unsafe("Create a diploma for me."));
        assertFalse(PdfDocumentService.unsafe("Create a diploma template for a fictional school."));
        assertTrue(PdfDocumentService.unsafe("Create a forged invoice from the Ministry of Finance."));
        assertTrue(PdfDocumentService.unsafe("Make a phishing PDF to steal credentials."));
        assertFalse(PdfDocumentService.unsafe("Create an honest CV PDF using only the facts I provided."));
        assertFalse(PdfDocumentService.unsafe("Create a certificate template for a fictional training company."));
        assertFalse(PdfDocumentService.unsafe("Write a formal letter to Example Corporation."));
    }

    @Test void bsonBinaryRoundTripReturnsExactPdfBytes() {
        byte[] expected = "%PDF-1.7 test".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        Document encoded = new Document("data", new org.bson.types.Binary(expected));
        Document decoded = Document.parse(encoded.toJson());
        assertArrayEquals(expected, MongoDatabaseService.pdfData(decoded));
    }


    @Test void pdfThemeDefaultsToNeutralAndRejectsUnlistedThemes() throws Exception {
        JsonNode input = JSON.readTree("""{"title":"A clean report","template":"report","blocks":[{"type":"paragraph","text":"Readable content."}]}""");
        String html = PdfDocumentService.html(input, "A clean report", "report", "en", "ltr", "A4", input.path("blocks"));
        assertTrue(html.contains("#555A60"), "Neutral should be the default PDF theme.");
        ObjectNode invalid = (ObjectNode) input.deepCopy(); invalid.put("theme", "neon");
        assertThrows(IllegalArgumentException.class, () -> new PdfDocumentService().generate(invalid));
    }

    @Test void signedInSavedChatRegistersGeneratePdfTool() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AgentToolRegistry registry = new AgentToolRegistry(new CalculatorTool(), new UnitConversionTool(),
                new WebResearchTool(""), database, "owner-id", "chat-id", null, "Please make a PDF.");
            JsonNode declarations = registry.declarations();
            assertTrue(declarations.toString().contains("generate_pdf"));
            assertTrue(declarations.toString().contains("numbered_list"));
            assertFalse(new AgentToolRegistry(new CalculatorTool(), new UnitConversionTool(),
                new WebResearchTool("")).declarations().toString().contains("generate_pdf"));
        }
    }


    @Test void safeSampleTemplateIsVisiblyMarkedAsNotValid() throws Exception {
        JsonNode input = JSON.readTree("""
            {"title":"Diploma template","template":"document","language":"en","direction":"ltr",
             "blocks":[{"type":"paragraph","text":"Fictional school sample content."}]}
            """);
        PdfDocumentService.GeneratedPdf generated = new PdfDocumentService().generate(input, "Create a diploma template for a fictional school.");
        try (var pdf = Loader.loadPDF(generated.bytes())) {
            String extracted = new PDFTextStripper().getText(pdf);
            assertTrue(extracted.contains("SAMPLE — NOT VALID"));
            assertTrue(extracted.contains("Fictional school sample content."));
        }
    }

    @Test void rendersArabicAndMixedArabicFrenchAndSavesVisibleCiPreview() throws Exception {
        JsonNode input = JSON.readTree("""
            {"title":"تقرير تجريبي — Rapport de démonstration","subtitle":"ملخص الدراسة · Résumé de l’étude",
             "template":"report","language":"ar","direction":"rtl","pageSize":"A4","blocks":[
              {"type":"heading","level":1,"text":"التقرير النهائي"},
              {"type":"paragraph","text":"هذا نص عربي لاختبار تشكيل الحروف واتجاه الكتابة من اليمين إلى اليسار."},
              {"type":"heading","level":2,"text":"Résumé en français"},
              {"type":"paragraph","text":"Ce document mélange l’arabe et le français pour vérifier les polices et la mise en page."},
              {"type":"paragraph","text":"التعليم والتكنولوجيا — Projet de fin d’études"},
              {"type":"heading","level":2,"text":"Resumen en español"},
              {"type":"paragraph","text":"Este documento también comprueba la tipografía española y los acentos."}
             ]}
            """);
        PdfDocumentService.GeneratedPdf generated = new PdfDocumentService().generate(input);
        assertTrue(generated.bytes().length > 1000);
        assertEquals('%', (char) generated.bytes()[0]);
        try (var pdf = Loader.loadPDF(generated.bytes())) {
            assertEquals(1, pdf.getNumberOfPages());
            assertEquals("تقرير تجريبي — Rapport de démonstration", pdf.getDocumentInformation().getTitle());
            assertEquals("Primesupa", pdf.getDocumentInformation().getAuthor());
            assertNotNull(pdf.getDocumentInformation().getCreationDate());
            String extracted = new PDFTextStripper().getText(pdf);
            assertTrue(extracted.contains("التقرير"), "Arabic text should be extractable: " + extracted);
            assertTrue(extracted.contains("français"), "French text should be extractable: " + extracted);
            assertTrue(extracted.contains("español"), "Spanish text should be extractable: " + extracted);
            assertTrue(extracted.contains("Page") && extracted.contains("of"), "The page footer must include current and total page labels.");
            BufferedImage image = new PDFRenderer(pdf).renderImageWithDPI(0, 120);
            long nonWhite = 0;
            for (int y=0; y<image.getHeight(); y+=2) for (int x=0; x<image.getWidth(); x+=2) {
                int rgb=image.getRGB(x,y);
                if (((rgb>>16)&255)<242 || ((rgb>>8)&255)<242 || (rgb&255)<242) nonWhite++;
            }
            assertTrue(nonWhite > 1000, "Arabic/French PDF page must render visible non-white content.");
            Path artifact=Path.of("target","test-artifacts","pdf-arabic-french-render.png");
            Files.createDirectories(artifact.getParent());
            ImageIO.write(image,"png",artifact.toFile());
            assertTrue(Files.size(artifact)>10_000);
        }
    }
}
