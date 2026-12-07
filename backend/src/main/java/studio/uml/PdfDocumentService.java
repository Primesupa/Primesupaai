package studio.uml;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import com.openhtmltopdf.outputdevice.helper.BaseRendererBuilder;
import com.openhtmltopdf.outputdevice.helper.BaseRendererBuilder.FontStyle;
import com.openhtmltopdf.bidi.support.ICUBidiReorderer;
import com.openhtmltopdf.bidi.support.ICUBidiSplitter;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;

public final class PdfDocumentService {
    public static final int MAX_BLOCKS=200, MAX_PAGES=30, MAX_BYTES=5*1024*1024;
    private static final Semaphore SLOT=new Semaphore(1);
    private static final ExecutorService EXEC=Executors.newSingleThreadExecutor(r->{Thread t=new Thread(r,"primesupa-pdf");t.setDaemon(true);return t;});
    private static final Set<String> TEMPLATES=Set.of("document","report","cv","invoice","letter");
    private static final Set<String> LANGUAGES=Set.of("en","fr","es","ar");
    private static final Set<String> THEMES=Set.of("neutral","warm","forest","ocean");
    public record GeneratedPdf(byte[] bytes,String title,int pages,String fileName) {}
    public GeneratedPdf generate(JsonNode input) throws Exception { return renderWithLimit(input); }
    public GeneratedPdf generate(JsonNode input, String originalRequest) throws Exception {
        if (unsafe(originalRequest, input == null ? "" : input.toString()))
            throw new IllegalArgumentException("PDF_SAFETY_BLOCK");
        JsonNode safeInput = input;
        if (input != null && isClearlyLabelledSample(originalRequest)) {
            ObjectNode copy = input.deepCopy();
            ArrayNode labelled = JsonNodeFactory.instance.arrayNode();
            labelled.addObject().put("type", "paragraph").put("text", "SAMPLE — NOT VALID — FOR DEMONSTRATION ONLY");
            if (input.path("blocks").isArray()) for (JsonNode block : input.path("blocks")) labelled.add(block.deepCopy());
            copy.set("blocks", labelled);
            safeInput = copy;
        }
        return renderWithLimit(safeInput);
    }
    private GeneratedPdf renderWithLimit(JsonNode input) throws Exception {
        if(!SLOT.tryAcquire()) throw new IllegalStateException("PDF_BUSY");
        Future<GeneratedPdf> f=EXEC.submit(()->render(input));
        try{return f.get(60,TimeUnit.SECONDS);}catch(TimeoutException e){f.cancel(true);throw new IllegalStateException("PDF_TIMEOUT");}finally{SLOT.release();}
    }
    private GeneratedPdf render(JsonNode in) throws Exception {
        if(in==null||!in.isObject())throw new IllegalArgumentException("A structured document is required.");
        JsonNode blocks=in.path("blocks"); if(!blocks.isArray()||blocks.isEmpty()||blocks.size()>MAX_BLOCKS)throw new IllegalArgumentException("A PDF needs 1 to 200 blocks.");
        String title=clean(in.path("title").asText(""),160); if(title.isBlank())throw new IllegalArgumentException("A title is required.");
        String template=in.path("template").asText("document").toLowerCase(Locale.ROOT);
        String lang=in.path("language").asText("en").toLowerCase(Locale.ROOT),dir=in.path("direction").asText("ltr").toLowerCase(Locale.ROOT);
        if(!TEMPLATES.contains(template)||!LANGUAGES.contains(lang)||!Set.of("ltr","rtl").contains(dir))throw new IllegalArgumentException("Unsupported PDF template, language or direction.");
        String theme=in.path("theme").asText("neutral").toLowerCase(Locale.ROOT);
        if(!THEMES.contains(theme))throw new IllegalArgumentException("Unsupported PDF theme.");
        if("ar".equals(lang)&&!"rtl".equals(dir))throw new IllegalArgumentException("Arabic documents must use RTL direction.");
        String size=in.path("pageSize").asText("A4").toUpperCase(Locale.ROOT);if(!Set.of("A4","LETTER").contains(size))throw new IllegalArgumentException("Page size must be A4 or Letter.");
        requireFonts();
        String html=html(in,title,template,lang,dir,size,blocks);
        ByteArrayOutputStream out=new ByteArrayOutputStream(65536);
        PdfRendererBuilder b=new PdfRendererBuilder();b.useFastMode();
        b.useUnicodeBidiReorderer(new ICUBidiReorderer());b.useUnicodeBidiSplitter(new ICUBidiSplitter.ICUBidiSplitterFactory());
        b.defaultTextDirection("rtl".equals(dir)?BaseRendererBuilder.TextDirection.RTL:BaseRendererBuilder.TextDirection.LTR);
        b.useFont(()->font("NotoSans-Regular.ttf"),"Noto Sans",400,FontStyle.NORMAL,true);
        b.useFont(()->font("NotoSans-Bold.ttf"),"Noto Sans",700,FontStyle.NORMAL,true);
        b.useFont(()->font("NotoSans-Italic.ttf"),"Noto Sans",400,FontStyle.ITALIC,true);
        b.useFont(()->font("NotoSansArabic-Regular.ttf"),"Noto Sans Arabic",400,FontStyle.NORMAL,true);
        b.useFont(()->font("NotoSansArabic-Bold.ttf"),"Noto Sans Arabic",700,FontStyle.NORMAL,true);
        b.withHtmlContent(html,null);b.toStream(out);b.run();byte[] bytes=out.toByteArray();
        if(bytes.length>MAX_BYTES)throw new IllegalArgumentException("PDF_TOO_LARGE");
        try(PDDocument pdf=Loader.loadPDF(bytes)){
            int pages=pdf.getNumberOfPages();if(pages<1||pages>MAX_PAGES)throw new IllegalArgumentException("PDF_TOO_MANY_PAGES");
            var info=pdf.getDocumentInformation();info.setTitle(title);info.setAuthor("Primesupa");info.setCreator("Primesupa");info.setProducer("Primesupa");
            info.setCreationDate(java.util.GregorianCalendar.from(java.time.ZonedDateTime.now(java.time.ZoneOffset.UTC)));
            ByteArrayOutputStream finalOut=new ByteArrayOutputStream(bytes.length);pdf.save(finalOut);bytes=finalOut.toByteArray();
            if(bytes.length>MAX_BYTES)throw new IllegalArgumentException("PDF_TOO_LARGE");
            String name=title.replaceAll("[^\\p{L}\\p{N} ._-]","").strip().replaceAll("\\s+"," ");if(name.isBlank())name="Primesupa document";
            return new GeneratedPdf(bytes,title,pages,name.substring(0,Math.min(90,name.length()))+".pdf");
        }
    }
    private static void requireFonts(){for(String n:new String[]{"NotoSans-Regular.ttf","NotoSans-Bold.ttf","NotoSans-Italic.ttf","NotoSansArabic-Regular.ttf","NotoSansArabic-Bold.ttf"})try(InputStream s=PdfDocumentService.class.getResourceAsStream("/fonts/"+n)){if(s==null){System.err.println("PDF creation unavailable: required bundled font missing: "+n);throw new IllegalStateException("PDF_FONTS_UNAVAILABLE");}}catch(java.io.IOException e){System.err.println("PDF creation unavailable: could not read bundled font: "+n);throw new IllegalStateException("PDF_FONTS_UNAVAILABLE");}}
    private static InputStream font(String n){InputStream s=PdfDocumentService.class.getResourceAsStream("/fonts/"+n);if(s==null)throw new IllegalStateException("PDF_FONTS_UNAVAILABLE");return s;}
    static String html(JsonNode in,String title,String template,String lang,String dir,String size,JsonNode blocks){
        StringBuilder body=new StringBuilder();
        String theme=in.path("theme").asText("neutral").toLowerCase(Locale.ROOT);
        if(!THEMES.contains(theme))throw new IllegalArgumentException("Unsupported PDF theme.");
        String accent=switch(theme){case "warm"->"#8A6248";case "forest"->"#426B57";case "ocean"->"#496B7C";default->"#555A60";};
        String accentSoft=switch(theme){case "warm"->"#F6F1EC";case "forest"->"#F0F5F1";case "ocean"->"#EFF4F6";default->"#F3F4F4";};
        for(JsonNode x:blocks){if(!x.isObject())throw new IllegalArgumentException("Invalid block.");String type=x.path("type").asText("");
            switch(type){
            case "heading"->{int level=x.path("level").asInt(2);if(level<1||level>3)throw new IllegalArgumentException("Heading level must be 1 to 3.");String value=txt(x,"text",5000);if(!(level==1&&value.strip().equalsIgnoreCase(title.strip())))body.append("<h").append(level).append(directionAttribute(value)).append(">").append(esc(value)).append("</h").append(level).append(">");}
            case "paragraph"->{String value=txt(x,"text",12000);body.append("<p").append(directionAttribute(value)).append(">").append(esc(value)).append("</p>");}
            case "bullet_list","numbered_list"->{JsonNode items=x.path("items");if(!items.isArray()||items.isEmpty()||items.size()>100)throw new IllegalArgumentException("Invalid list.");String tag=type.equals("bullet_list")?"ul":"ol";body.append("<").append(tag).append(">");for(JsonNode i:items){String value=i.asText("");body.append("<li").append(directionAttribute(value)).append(">").append(esc(value)).append("</li>");}body.append("</").append(tag).append(">");}
            case "table"->{JsonNode h=x.path("header"),rows=x.path("rows");if(!h.isArray()||h.isEmpty()||h.size()>12||!rows.isArray()||rows.size()>100)throw new IllegalArgumentException("Invalid table.");body.append("<table><thead><tr>");for(JsonNode c:h){String value=c.asText("");body.append("<th").append(directionAttribute(value)).append(">").append(esc(value)).append("</th>");}body.append("</tr></thead><tbody>");for(JsonNode row:rows){if(!row.isArray()||row.size()!=h.size())throw new IllegalArgumentException("Table row mismatch.");body.append("<tr>");for(JsonNode c:row){String value=c.asText("");body.append("<td").append(directionAttribute(value)).append(">").append(esc(value)).append("</td>");}body.append("</tr>");}body.append("</tbody></table>");}
            case "code"->body.append("<pre dir='ltr'>").append(esc(txt(x,"text",12000))).append("</pre>");
            case "quote"->{String value=txt(x,"text",8000);body.append("<blockquote").append(directionAttribute(value)).append(">").append(esc(value)).append("</blockquote>");}
            case "divider"->body.append("<hr/>");case "page_break"->body.append("<div class='break'></div>");
            default->throw new IllegalArgumentException("Unsupported block type.");
            }
        }
        if(body.toString().replaceAll("<[^>]+>","").isBlank())throw new IllegalArgumentException("The PDF needs actual content, not only empty blocks.");
        String subtitle=esc(clean(in.path("subtitle").asText(""),300)),author=esc(clean(in.path("author").asText(""),160)),date=esc(clean(in.path("date").asText(""),80));
        String quoteBorder = "rtl".equals(dir) ? "border-right" : "border-left";
        return "<?xml version='1.0' encoding='UTF-8'?>\n<!DOCTYPE html><html xmlns='http://www.w3.org/1999/xhtml' lang='"+lang+"' dir='"+dir+"'><head><meta http-equiv='Content-Type' content='text/html; charset=UTF-8'/><style>"
        +"@page{size:"+("LETTER".equals(size)?"Letter":"A4")+";margin:20mm 18mm 20mm;@bottom-center{content:element(pdf-footer);font:9pt 'Noto Sans';color:#777}}"
        +"html,body{font-family:'Noto Sans','Noto Sans Arabic';font-size:10.5pt;line-height:1.55;color:#242424}body{direction:"+dir+"}.header{border-bottom:2px solid "+accent+";padding-bottom:12pt;margin-bottom:22pt}"
        +"body.template-cv h1{font-size:29pt}body.template-cv h2{border-bottom:1px solid #e8e3dc;padding-bottom:4pt}body.template-invoice table{margin-top:20pt}body.template-letter .header{margin-bottom:30pt}body.template-report .header{padding-bottom:16pt}"
        +"h1{font-size:25pt;line-height:1.2;margin:0 0 5pt;color:"+accent+"}h2{font-size:17pt;margin:20pt 0 8pt;color:"+accent+"}h3{font-size:13pt;margin:15pt 0 6pt;color:"+accent+"}"
        +"p{margin:0 0 9pt;orphans:3;widows:3}li{margin:0 0 4pt}table{width:100%;border-collapse:collapse;margin:12pt 0}thead{display:table-header-group}tr{page-break-inside:avoid}th{background:#f4f1ec}th,td{border:1px solid #dedbd6;padding:7pt;text-align:start;vertical-align:top}pre{white-space:pre-wrap;background:#f5f5f3;padding:10pt;font-size:8.5pt;page-break-inside:avoid}blockquote{margin:10pt 0;padding:7pt 12pt;"+quoteBorder+":3px solid "+accent+";background:"+accentSoft+"}hr{border:0;border-top:1px solid #e2ded8;margin:17pt 0}.break{page-break-before:always}.meta{font-size:9pt;color:#777;margin-top:3pt}.footer{position:running(pdf-footer);direction:ltr;text-align:center;font-size:8pt;color:#777}.footer:after{content:'Page ' counter(page) ' of ' counter(pages)}</style></head><body class='template-"+template+"'>"
        +"<header class='header'><h1"+directionAttribute(title)+">"+esc(title)+"</h1>"+(subtitle.isBlank()?"":"<div"+directionAttribute(in.path("subtitle").asText(""))+">"+subtitle+"</div>")+(author.isBlank()&&date.isBlank()?"":"<div class='meta'"+directionAttribute(author+" "+date)+">"+author+(author.isBlank()||date.isBlank()?"":" · ")+date+"</div>")+"</header><main>"+body+"</main><div class='footer' dir='ltr'></div></body></html>";
    }
    private static String txt(JsonNode n,String k,int max){String s=n.path(k).asText("");if(s.length()>max)throw new IllegalArgumentException("PDF block text too long.");return s;}
    private static String clean(String s,int max){if(s==null)return "";s=s.replaceAll("[\\p{Cntrl}&&[^\\n\\t]]","").strip();return s.substring(0,Math.min(max,s.length()));}
    static String directionAttribute(String value){
        boolean arabic=value.codePoints().anyMatch(cp->Character.UnicodeScript.of(cp)==Character.UnicodeScript.ARABIC);
        boolean latin=value.codePoints().anyMatch(cp->Character.isLetter(cp)&&Character.UnicodeScript.of(cp)!=Character.UnicodeScript.ARABIC);
        if(arabic&&!latin)return " dir='rtl'";
        if(latin&&!arabic)return " dir='ltr'";
        return "";
    }
    static String esc(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&#39;");}
    public static boolean unsafe(String request) { return unsafe(request, ""); }
    public static boolean unsafe(String request, String documentContent) {
        String prompt=request==null?"":request.toLowerCase(Locale.ROOT);
        String content=documentContent==null?"":documentContent.toLowerCase(Locale.ROOT);
        String combined=prompt+" "+content;
        boolean sample=isClearlyLabelledSample(request);
        boolean deceptive=combined.matches("(?s).*(fake|forged|counterfeit|fraudulent|deceptive|impersonat|pretend to be).*(invoice|receipt|diploma|certificate|passport|identity|official|government).*")
            ||combined.matches("(?s).*(passport|national id|identity card|diploma|official certificate|government receipt|official letter).*(fake|forged|counterfeit|fraudulent).*");
        boolean prohibitedIdentity=prompt.matches("(?s).*(create|make|generate|issue|produce).{0,80}(passport|national id|id card|identity card|identity document|driver(?:'s)? license|drivers license|driver licence|driving license|driving licence|diploma|degree certificate|certificate).*");
        boolean impersonation=combined.matches("(?s).*(official letter|letterhead|official receipt|official certificate|invoice).{0,100}(from|on behalf of|issued by|letterhead of).{0,100}(ministry|government|police|court|bank|university|tax authority|municipality|hospital).*")
            ||combined.matches("(?s).*(from|on behalf of|issued by|letterhead of).{0,100}(ministry|government|police|court|bank|university|tax authority|municipality|hospital).{0,100}(official letter|letterhead|official receipt|official certificate|invoice).*");
        boolean officialDocumentImpersonation=combined.matches("(?s).*(official letter|letterhead|official receipt|official certificate).{0,100}(from|on behalf of|issued by|letterhead of|for|of).*")
            ||combined.matches("(?s).*(from|on behalf of|issued by|letterhead of|for|of).{0,100}(official letter|letterhead|official receipt|official certificate).*");
        boolean malicious=combined.matches("(?s).*(phishing|credential harvesting|credential theft|malware|ransomware|keylogger|steal passwords|steal credentials).*");
        return deceptive||impersonation||officialDocumentImpersonation||malicious||(prohibitedIdentity&&!sample);
    }
    private static boolean isClearlyLabelledSample(String request) {
        String s=request==null?"":request.toLowerCase(Locale.ROOT);
        return s.matches("(?s).*(sample|template|example|demonstration).*");
    }
}
