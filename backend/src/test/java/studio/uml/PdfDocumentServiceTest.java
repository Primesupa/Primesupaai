package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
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
        TestUsageQuotaStore store=new TestUsageQuotaStore();
        long now=1_000_000L;
        UsageQuotaService uploadQuota=new UsageQuotaService(store,java.time.Clock.fixed(
            java.time.Instant.ofEpochMilli(now),java.time.ZoneOffset.UTC));
        for(int i=0;i<10;i++)uploadQuota.reserve(UsageQuotaService.Kind.PDF_UPLOAD,rateKey,10,0,0);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->uploadQuota.reserve(UsageQuotaService.Kind.PDF_UPLOAD,rateKey,10,0,0));
        UsageQuotaService nextMinute=new UsageQuotaService(store,java.time.Clock.fixed(
            java.time.Instant.ofEpochMilli(now+60_001L),java.time.ZoneOffset.UTC));
        assertDoesNotThrow(()->nextMinute.reserve(UsageQuotaService.Kind.PDF_UPLOAD,rateKey,10,0,0));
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


    @Test void signedInSavedChatRegistersGeneratePdfTool() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AgentToolRegistry registry = new AgentToolRegistry(new CalculatorTool(), new UnitConversionTool(),
                new WebResearchTool(""), database, "owner-id", "chat-id", null, "Please make a PDF.");
            JsonNode declarations = registry.declarations();
            assertTrue(declarations.toString().contains("generate_pdf"));
            assertTrue(declarations.toString().contains("numbered_list"));
            assertTrue(declarations.toString().contains("navy"));
            assertTrue(declarations.toString().contains("#[0-9A-Fa-f]{6}"));
            assertTrue(declarations.toString().contains("theme"));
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
             "template":"report","theme":"neutral","language":"ar","direction":"rtl","pageSize":"A4","blocks":[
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

    @Test void themeAllowlistHexValidationAndAccessibleTextAccent() throws Exception {
        for (String theme : java.util.List.of("neutral","ink","navy","emerald","crimson","purple","teal","orange","mono"))
            assertNotNull(PdfDocumentService.palette(JSON.readTree("\"" + theme + "\"")));
        assertThrows(IllegalArgumentException.class, () -> PdfDocumentService.palette(JSON.getNodeFactory().textNode("electric")));
        assertThrows(IllegalArgumentException.class, () -> PdfDocumentService.palette(JSON.readTree("{\"accent\":\"#12345G\"}")));
        assertThrows(IllegalArgumentException.class, () -> PdfDocumentService.palette(JSON.readTree("{\"accent\":\"red; color: black\"}")));
        var yellow = PdfDocumentService.palette(JSON.readTree("{\"accent\":\"#FFFFAA\"}"));
        assertEquals("#FFFFAA", yellow.accent());
        assertTrue(PdfDocumentService.contrastRatio(yellow.accentText(), "#FFFFFF") >= 4.5);
        assertTrue(PdfDocumentService.contrastRatio("#1A1A1A", "#FFFFFF") >= 4.5);
        JsonNode neutralInput = JSON.readTree("{\"theme\":\"neutral\",\"blocks\":[{\"type\":\"paragraph\",\"text\":\"Readable text\"}]}");
        String neutral = PdfDocumentService.html(neutralInput,"A Neutral Document","document","en","ltr","A4",neutralInput.path("blocks"));
        assertTrue(neutral.contains("color:#1A1A1A"));
        assertFalse(neutral.contains("#F6821F"));
        JsonNode orangeInput = JSON.readTree("{\"theme\":\"orange\",\"blocks\":[{\"type\":\"paragraph\",\"text\":\"Readable text\"}]}");
        assertTrue(PdfDocumentService.html(orangeInput,"Orange","document","en","ltr","A4",orangeInput.path("blocks")).contains("#F6821F"));
        JsonNode customInput = JSON.readTree("{\"theme\":{\"accent\":\"#FFFFAA\"},\"blocks\":[{\"type\":\"paragraph\",\"text\":\"Readable text\"}]}");
        assertTrue(PdfDocumentService.html(customInput,"Custom","document","en","ltr","A4",customInput.path("blocks")).contains("#FFFFAA"));
    }

    @Test void firstHeadingMatchingTitleOrSubtitleIsRemoved() throws Exception {
        JsonNode input = JSON.readTree("""
            {"title":"The Keeper of the Old Clock","subtitle":"A Short Story","blocks":[
              {"type":"heading","level":1,"text":"  the keeper OF the old clock  "},
              {"type":"paragraph","text":"The story begins."}
            ]}
            """);
        String html = PdfDocumentService.html(input,input.path("title").asText(),"document","en","ltr","A4",input.path("blocks"));
        assertEquals(1, html.split("<h1",-1).length-1);
        assertFalse(html.contains("<h2 id='section-0'>"));
        JsonNode subtitle = JSON.readTree("""
            {"title":"A Document","subtitle":"A Short Story","blocks":[
              {"type":"heading","level":2,"text":"A Short Story"},
              {"type":"paragraph","text":"Body."}
            ]}
            """);
        String subtitleHtml=PdfDocumentService.html(subtitle,"A Document","document","en","ltr","A4",subtitle.path("blocks"));
        assertFalse(subtitleHtml.contains("<h2 id='section-0'>A Short Story</h2>"));
    }

    @Test void invoiceTotalsUseOnlySuppliedLineItemsAndMissingFieldsStayPlaceholders() throws Exception {
        JsonNode complete=JSON.readTree("""
            {"from":"Studio A","billTo":"Client B","paymentTerms":"Due in 14 days",
             "items":[{"description":"Design","quantity":2,"unitPrice":12.50},{"description":"Print","quantity":1,"unitPrice":5}],
             "blocks":[{"type":"paragraph","text":"Invoice note"}]}
            """);
        String rendered=PdfDocumentService.html(complete,"Invoice","invoice","en","ltr","A4",complete.path("blocks"));
        assertTrue(rendered.contains("<td>30</td>") || rendered.contains(">30</td>"));
        assertTrue(rendered.contains("Bill to"));
        assertTrue(rendered.contains("Due in 14 days"));
        JsonNode incomplete=JSON.readTree("""
            {"blocks":[{"type":"paragraph","text":"No amounts were supplied."}],
             "items":[{"description":"Service"}]}
            """);
        String withoutTotals=PdfDocumentService.html(incomplete,"Invoice","invoice","en","ltr","A4",incomplete.path("blocks"));
        assertTrue(withoutTotals.contains("[Client name and address]"));
        assertTrue(withoutTotals.contains("[Quantity]"));
        assertTrue(withoutTotals.contains("[Unit price]"));
        assertTrue(withoutTotals.contains("[Payment terms]"));
        assertFalse(withoutTotals.contains("<table class='invoice-totals'>"));
        assertFalse(withoutTotals.contains("<td>Total</td>"));
    }

    @Test void cvAndLetterMetadataAndDownloadNamesStayGeneric() throws Exception {
        for (String template : java.util.List.of("cv","letter")) {
            JsonNode input=JSON.readTree("""
                {"title":"Ayoub Belkacemi","template":"document","blocks":[{"type":"paragraph","text":"Personal content."}]}
                """);
            ((com.fasterxml.jackson.databind.node.ObjectNode)input).put("template",template);
            PdfDocumentService.GeneratedPdf generated=new PdfDocumentService().generate(input);
            assertEquals("cv".equals(template)?"cv.pdf":"letter.pdf",generated.fileName());
            try(var pdf=Loader.loadPDF(generated.bytes())){
                assertEquals("cv".equals(template)?"Curriculum Vitae":"Letter",pdf.getDocumentInformation().getTitle());
            }
        }
    }

    @Test void rendersAllTemplatesAndThreeThemesAsNonBlankCiArtifacts() throws Exception {
        String[] themes={"neutral","navy","mono"};
        String[] templates={"document","report","cv","invoice","letter"};
        String longText="A carefully typeset sample paragraph demonstrates readable body text, spacing, and stable page layout. ".repeat(9);
        for(String template:templates)for(String theme:themes){
            com.fasterxml.jackson.databind.node.ObjectNode input=JSON.createObjectNode();
            input.put("title","Sample "+template.toUpperCase(java.util.Locale.ROOT)).put("template",template).put("theme",theme).put("language","en").put("direction","ltr");
            input.put("author","Primesupa sample").put("date","7 December 2026").put("subtitle","Document rendering quality sample");
            if("cv".equals(template))input.put("contact","email@example.com · +213 555 000 000");
            if("letter".equals(template)){input.put("sender","Sender details");input.put("recipient","Recipient details");input.put("subject","Sample correspondence");input.put("closing","Sincerely,");input.put("signature","Sample Sender");}
            if("invoice".equals(template)){input.put("from","Primesupa sample");input.put("billTo","Sample client");input.put("paymentTerms","Payment terms as supplied");ArrayNode items=input.putArray("items");items.addObject().put("description","Sample service").put("quantity",2).put("unitPrice",15);}
            if("cv".equals(template)){ArrayNode skills=input.putArray("skills");skills.add("Java");skills.add("Design");skills.add("Research");}
            ArrayNode blocks=input.putArray("blocks");
            for(int n=0;n<5;n++)blocks.addObject().put("type","heading").put("level",n==0?1:2).put("text","Section "+(n+1));
            for(int n=0;n<18;n++)blocks.addObject().put("type","paragraph").put("text",longText);
            PdfDocumentService.GeneratedPdf generated=new PdfDocumentService().generate(input);
            try(var pdf=Loader.loadPDF(generated.bytes())){
                BufferedImage image=new PDFRenderer(pdf).renderImageWithDPI(0,72);
                long visible=0;for(int y=0;y<image.getHeight();y+=3)for(int x=0;x<image.getWidth();x+=3){int rgb=image.getRGB(x,y);if(((rgb>>16)&255)<242||((rgb>>8)&255)<242||(rgb&255)<242)visible++;}
                assertTrue(visible>300,"Rendered sample should not be blank: "+template+" "+theme);
                Path path=Path.of("target","test-artifacts","pdf-sample-"+template+"-"+theme+".png");
                Files.createDirectories(path.getParent());ImageIO.write(image,"png",path.toFile());assertTrue(Files.size(path)>1000);
            }
        }
    }
    @Test void onePageRequestsUseCompactLayoutWithoutClippingContent() throws Exception {
        JsonNode input=JSON.readTree("""
            {"title":"A Short Story","blocks":[{"type":"paragraph","text":"A story remains prose without generated headings."}]}
            """);
        com.fasterxml.jackson.databind.node.ObjectNode compact=input.deepCopy();
        compact.put("_onePageRequested",true);
        String html=PdfDocumentService.html(compact,"A Short Story","document","en","ltr","A4",compact.path("blocks"));
        assertTrue(html.contains("one-page-requested"));
        assertFalse(html.contains("class='toc'"));
        assertFalse(html.contains("<h2"));
    }

    @Test void reportHeadingNumbersAndContentsPageUseSemanticHeadingHierarchy() throws Exception {
        JsonNode input=JSON.readTree("""
            {"title":"Annual Report","blocks":[
              {"type":"heading","level":2,"text":"Overview"},
              {"type":"heading","level":3,"text":"Scope"},
              {"type":"heading","level":2,"text":"Results"},
              {"type":"heading","level":3,"text":"Findings"}
            ]}
            """);
        String html=PdfDocumentService.html(input,"Annual Report","report","en","ltr","A4",input.path("blocks"),true);
        assertTrue(html.contains("class='toc'"));
        assertTrue(html.contains("counter(report-h2) '.'"));
        assertTrue(html.contains("counter(report-h2) '.' counter(report-h3)"));
    }

}
