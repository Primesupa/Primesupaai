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
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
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
    private static final Set<String> THEMES=Set.of("neutral","ink","navy","emerald","crimson","purple","teal","orange","mono");
    public record GeneratedPdf(byte[] bytes,String title,int pages,String fileName) {}
    record PdfPalette(String accent,String accentText,String soft,boolean mono) {}
    public GeneratedPdf generate(JsonNode input) throws Exception { return renderWithLimit(input); }
    public GeneratedPdf generate(JsonNode input,String originalRequest) throws Exception {
        if(unsafe(originalRequest,input==null?"":input.toString())) throw new IllegalArgumentException("PDF_SAFETY_BLOCK");
        JsonNode safeInput=input;
        if(input!=null&&input.isObject()&&originalRequest!=null&&originalRequest.matches("(?is).*\\b(one[ -]page|one page story)\\b.*")){
            ObjectNode compact=input.deepCopy();compact.put("_onePageRequested",true);safeInput=compact;
        }
        if(safeInput!=null&&isClearlyLabelledSample(originalRequest)){
            ObjectNode copy=safeInput.deepCopy();ArrayNode labelled=JsonNodeFactory.instance.arrayNode();
            labelled.addObject().put("type","paragraph").put("text","SAMPLE — NOT VALID — FOR DEMONSTRATION ONLY");
            if(safeInput.path("blocks").isArray())for(JsonNode block:safeInput.path("blocks"))labelled.add(block.deepCopy());
            copy.set("blocks",labelled);safeInput=copy;
        }
        return renderWithLimit(safeInput);
    }
    private GeneratedPdf renderWithLimit(JsonNode input)throws Exception{
        if(!SLOT.tryAcquire())throw new IllegalStateException("PDF_BUSY");
        Future<GeneratedPdf> f=EXEC.submit(()->render(input));
        try{return f.get(60,TimeUnit.SECONDS);}catch(TimeoutException e){f.cancel(true);throw new IllegalStateException("PDF_TIMEOUT");}finally{SLOT.release();}
    }
    private GeneratedPdf render(JsonNode in)throws Exception{
        if(in==null||!in.isObject())throw new IllegalArgumentException("A structured document is required.");
        JsonNode blocks=in.path("blocks");if(!blocks.isArray()||blocks.isEmpty()||blocks.size()>MAX_BLOCKS)throw new IllegalArgumentException("A PDF needs 1 to 200 blocks.");
        String title=clean(in.path("title").asText(""),160);if(title.isBlank())throw new IllegalArgumentException("A title is required.");
        String template=in.path("template").asText("document").toLowerCase(Locale.ROOT);
        String lang=in.path("language").asText("en").toLowerCase(Locale.ROOT),dir=in.path("direction").asText("ltr").toLowerCase(Locale.ROOT);
        if(!TEMPLATES.contains(template)||!LANGUAGES.contains(lang)||!Set.of("ltr","rtl").contains(dir))throw new IllegalArgumentException("Unsupported PDF template, language or direction.");
        palette(in.path("theme"));
        if("ar".equals(lang)&&!"rtl".equals(dir))throw new IllegalArgumentException("Arabic documents must use RTL direction.");
        String size=in.path("pageSize").asText("A4").toUpperCase(Locale.ROOT);if(!Set.of("A4","LETTER").contains(size))throw new IllegalArgumentException("Page size must be A4 or Letter.");
        requireFonts();
        String markup=html(in,title,template,lang,dir,size,blocks,false);
        byte[] bytes=renderBytes(markup,dir);
        int pages=pageCount(bytes);
        if("report".equals(template)&&pages>2&&headingCount(blocks)>=4){
            markup=html(in,title,template,lang,dir,size,blocks,true);
            bytes=renderBytes(markup,dir);pages=pageCount(bytes);
        }
        if(pages<1||pages>MAX_PAGES)throw new IllegalArgumentException("PDF_TOO_MANY_PAGES");
        try(PDDocument pdf=Loader.loadPDF(bytes)){
            var info=pdf.getDocumentInformation();
            String metadataTitle="cv".equals(template)?"Curriculum Vitae":"letter".equals(template)?"Letter":title;
            info.setTitle(metadataTitle);info.setAuthor("Primesupa");info.setCreator("Primesupa");info.setProducer("Primesupa");
            info.setCreationDate(java.util.GregorianCalendar.from(java.time.ZonedDateTime.now(java.time.ZoneOffset.UTC)));
            ByteArrayOutputStream finalOut=new ByteArrayOutputStream(bytes.length);pdf.save(finalOut);bytes=finalOut.toByteArray();
            if(bytes.length>MAX_BYTES)throw new IllegalArgumentException("PDF_TOO_LARGE");
            String name=title.replaceAll("[^\\p{L}\\p{N} ._-]","").strip().replaceAll("\\s+"," ");
            if("cv".equals(template))name="cv";else if("letter".equals(template))name="letter";else if(name.isBlank())name="Primesupa document";
            return new GeneratedPdf(bytes,title,pages,name.substring(0,Math.min(90,name.length()))+".pdf");
        }
    }
    private static byte[] renderBytes(String markup,String dir)throws Exception{
        ByteArrayOutputStream out=new ByteArrayOutputStream(65536);PdfRendererBuilder b=new PdfRendererBuilder();b.useFastMode();
        b.useUnicodeBidiReorderer(new ICUBidiReorderer());b.useUnicodeBidiSplitter(new ICUBidiSplitter.ICUBidiSplitterFactory());
        b.defaultTextDirection("rtl".equals(dir)?BaseRendererBuilder.TextDirection.RTL:BaseRendererBuilder.TextDirection.LTR);
        b.useFont(()->font("NotoSans-Regular.ttf"),"Noto Sans",400,FontStyle.NORMAL,true);
        b.useFont(()->font("NotoSans-Bold.ttf"),"Noto Sans",700,FontStyle.NORMAL,true);
        b.useFont(()->font("NotoSans-Italic.ttf"),"Noto Sans",400,FontStyle.ITALIC,true);
        b.useFont(()->font("NotoSansArabic-Regular.ttf"),"Noto Sans Arabic",400,FontStyle.NORMAL,true);
        b.useFont(()->font("NotoSansArabic-Bold.ttf"),"Noto Sans Arabic",700,FontStyle.NORMAL,true);
        b.withHtmlContent(markup,null);b.toStream(out);b.run();byte[] bytes=out.toByteArray();
        if(bytes.length>MAX_BYTES)throw new IllegalArgumentException("PDF_TOO_LARGE");return bytes;
    }
    private static int pageCount(byte[] bytes)throws Exception{try(PDDocument pdf=Loader.loadPDF(bytes)){return pdf.getNumberOfPages();}}
    private static int headingCount(JsonNode blocks){int count=0;for(JsonNode b:blocks)if("heading".equals(b.path("type").asText()))count++;return count;}
    private static void requireFonts(){for(String n:new String[]{"NotoSans-Regular.ttf","NotoSans-Bold.ttf","NotoSans-Italic.ttf","NotoSansArabic-Regular.ttf","NotoSansArabic-Bold.ttf"})try(InputStream s=PdfDocumentService.class.getResourceAsStream("/fonts/"+n)){if(s==null){System.err.println("PDF creation unavailable: required bundled font missing: "+n);throw new IllegalStateException("PDF_FONTS_UNAVAILABLE");}}catch(java.io.IOException e){System.err.println("PDF creation unavailable: could not read bundled font: "+n);throw new IllegalStateException("PDF_FONTS_UNAVAILABLE");}}
    private static InputStream font(String n){InputStream s=PdfDocumentService.class.getResourceAsStream("/fonts/"+n);if(s==null)throw new IllegalStateException("PDF_FONTS_UNAVAILABLE");return s;}

    static PdfPalette palette(JsonNode theme){
        String key=theme==null||theme.isMissingNode()||theme.isNull()?"neutral":theme.isTextual()?theme.asText().toLowerCase(Locale.ROOT):"";
        String accent,soft;boolean mono=false;
        if(theme!=null&&theme.isObject()){
            if(theme.size()!=1||!theme.has("accent")||!theme.path("accent").isTextual()||!theme.path("accent").asText().matches("^#[0-9A-Fa-f]{6}$"))throw new IllegalArgumentException("A custom PDF accent must be a six-digit hex colour.");
            accent=theme.path("accent").asText().toUpperCase(Locale.ROOT);soft="#FFFFFF";
        }else{
            if(!THEMES.contains(key))throw new IllegalArgumentException("Unsupported PDF theme.");
            switch(key){
                case "ink"->{accent="#343A40";soft="#FFFFFF";}
                case "navy"->{accent="#24476B";soft="#FFFFFF";}
                case "emerald"->{accent="#287451";soft="#FFFFFF";}
                case "crimson"->{accent="#A83242";soft="#FFFFFF";}
                case "purple"->{accent="#70509A";soft="#FFFFFF";}
                case "teal"->{accent="#247B7A";soft="#FFFFFF";}
                case "orange"->{accent="#F6821F";soft="#FFFFFF";}
                case "mono"->{accent="#333333";soft="#FFFFFF";mono=true;}
                default->{accent="#777777";soft="#FFFFFF";}
            }
        }
        return new PdfPalette(accent,darkenForContrast(accent),soft,mono);
    }
    static double contrastRatio(String foreground,String background){
        double a=luminance(foreground),b=luminance(background);double hi=Math.max(a,b),lo=Math.min(a,b);return (hi+0.05)/(lo+0.05);
    }
    static String darkenForContrast(String hex){
        if(hex==null||!hex.matches("^#[0-9A-Fa-f]{6}$"))throw new IllegalArgumentException("Invalid colour.");
        if(contrastRatio(hex,"#FFFFFF")>=4.5)return hex.toUpperCase(Locale.ROOT);
        int r=Integer.parseInt(hex.substring(1,3),16),g=Integer.parseInt(hex.substring(3,5),16),b=Integer.parseInt(hex.substring(5,7),16);
        for(double factor=0.01;factor<=1.0;factor+=0.01){
            String candidate=String.format(Locale.ROOT,"#%02X%02X%02X",(int)Math.round(r*(1-factor)),(int)Math.round(g*(1-factor)),(int)Math.round(b*(1-factor)));
            if(contrastRatio(candidate,"#FFFFFF")>=4.5)return candidate;
        }
        return "#000000";
    }
    private static double luminance(String hex){
        double[] c=new double[3];for(int i=0;i<3;i++){double v=Integer.parseInt(hex.substring(1+i*2,3+i*2),16)/255.0;c[i]=v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);}
        return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
    }
    private static String norm(String value){return value==null?"":value.strip().replaceAll("\\s+"," ").toLowerCase(Locale.ROOT);}
    static String html(JsonNode in,String title,String template,String lang,String dir,String size,JsonNode blocks){return html(in,title,template,lang,dir,size,blocks,false);}
    static String html(JsonNode in,String title,String template,String lang,String dir,String size,JsonNode blocks,boolean includeToc){
        StringBuilder body=new StringBuilder();PdfPalette colors=palette(in.path("theme"));
        String accent=colors.accent(),accentText=colors.accentText();
        for(int index=0;index<blocks.size();index++){
            JsonNode x=blocks.get(index);if(!x.isObject())throw new IllegalArgumentException("Invalid block.");
            String type=x.path("type").asText("");
            if(index==0&&"heading".equals(type)&&(norm(txt(x,"text",5000)).equals(norm(title))||norm(txt(x,"text",5000)).equals(norm(in.path("subtitle").asText("")))))continue;
            switch(type){
                case "heading"->{int level=x.path("level").asInt(2);if(level<1||level>3)throw new IllegalArgumentException("Heading level must be 1 to 3.");String value=txt(x,"text",5000);body.append("<h").append(level).append(" id='section-").append(index).append("'").append(directionAttribute(value)).append(">").append(esc(value)).append("</h").append(level).append(">");}
                case "paragraph"->{String value=txt(x,"text",12000);body.append("<p").append(directionAttribute(value)).append(">").append(esc(value)).append("</p>");}
                case "bullet_list","numbered_list"->{JsonNode items=x.path("items");if(!items.isArray()||items.isEmpty()||items.size()>100)throw new IllegalArgumentException("Invalid list.");String tag=type.equals("bullet_list")?"ul":"ol";body.append("<").append(tag).append(">");for(JsonNode item:items){String value=item.asText("");body.append("<li").append(directionAttribute(value)).append(">").append(esc(value)).append("</li>");}body.append("</").append(tag).append(">");}
                case "table"->{JsonNode h=x.path("header"),rows=x.path("rows");if(!h.isArray()||h.isEmpty()||h.size()>12||!rows.isArray()||rows.size()>100)throw new IllegalArgumentException("Invalid table.");body.append("<table><thead><tr>");for(JsonNode cell:h){String value=cell.asText("");body.append("<th").append(directionAttribute(value)).append(">").append(esc(value)).append("</th>");}body.append("</tr></thead><tbody>");for(JsonNode row:rows){if(!row.isArray()||row.size()!=h.size())throw new IllegalArgumentException("Table row mismatch.");body.append("<tr>");for(JsonNode cell:row){String value=cell.asText("");body.append("<td").append(directionAttribute(value)).append(">").append(esc(value)).append("</td>");}body.append("</tr>");}body.append("</tbody></table>");}
                case "code"->body.append("<pre dir='ltr'>").append(esc(txt(x,"text",12000))).append("</pre>");
                case "quote"->{String value=txt(x,"text",8000);body.append("<blockquote").append(directionAttribute(value)).append(">").append(esc(value)).append("</blockquote>");}
                case "divider"->body.append("<hr/>");case "page_break"->body.append("<div class='break'></div>");
                default->throw new IllegalArgumentException("Unsupported block type.");
            }
        }
        if(body.toString().replaceAll("<[^>]+>","").isBlank()&&!"invoice".equals(template))throw new IllegalArgumentException("The PDF needs actual content, not only empty blocks.");
        String subtitle=esc(clean(in.path("subtitle").asText(""),300)),author=esc(clean(in.path("author").asText(""),160)),date=esc(clean(in.path("date").asText(""),80));
        String titleHtml="<h1"+directionAttribute(title)+">"+esc(title)+"</h1>";
        String header;
        if("cv".equals(template)){
            String contact=esc(clean(in.path("contact").asText(""),400));
            header="<header class='header cv-header'>"+titleHtml+(contact.isBlank()?"":"<div class='contact'>"+contact+"</div>")+"</header>";
            JsonNode skills=in.path("skills");
            if(skills.isArray()&&!skills.isEmpty()){
                body.append("<section class='skills'><h2>Skills</h2><table><tbody>");
                for(int i=0;i<skills.size();i+=2){body.append("<tr><td>").append(esc(skills.get(i).asText(""))).append("</td><td>").append(i+1<skills.size()?esc(skills.get(i+1).asText("")):"").append("</td></tr>");}
                body.append("</tbody></table></section>");
            }
        }else if("letter".equals(template)){
            String sender=esc(clean(in.path("sender").asText("[Sender details]"),500)),recipient=esc(clean(in.path("recipient").asText("[Recipient details]"),500));
            String subject=esc(clean(in.path("subject").asText("[Subject]"),300));
            header="<div class='letter-sender'>"+sender+"</div><div class='letter-date'>"+(date.isBlank()?"[Date]":date)+"</div><div class='letter-recipient'>"+recipient+"</div><div class='letter-subject'>Subject: "+subject+"</div>";
            String closing=esc(clean(in.path("closing").asText("Sincerely,"),100)),signature=esc(clean(in.path("signature").asText("[Your name]"),160));
            body.append("<div class='letter-closing'>").append(closing).append("<div class='signature'>").append(signature).append("</div></div>");
        }else if("invoice".equals(template)){
            header="<header class='header invoice-header'>"+titleHtml+"</header>"+invoiceHtml(in,dir);
        }else{
            header="<header class='header'>"+titleHtml+(subtitle.isBlank()?"":"<div class='subtitle'>"+subtitle+"</div>")+("report".equals(template)&&(author.isBlank()&&date.isBlank())?"":("report".equals(template)?"<div class='meta'>"+(author.isBlank()?"":author)+(author.isBlank()||date.isBlank()?"":" · ")+date+"</div>":""))+"</header>";
        }
        String toc="";
        if(includeToc&&"report".equals(template)){
            StringBuilder items=new StringBuilder();for(int i=0;i<blocks.size();i++){JsonNode b=blocks.get(i);if("heading".equals(b.path("type").asText())){String value=esc(b.path("text").asText(""));items.append("<li class='toc-level-").append(b.path("level").asInt(2)).append("'><a href='#section-").append(i).append("'>").append(value).append("</a></li>");}}
            toc="<section class='toc'><h2>Contents</h2><ol>"+items+"</ol></section>";
        }
        String runningHeader="<div class='running-header'>"+esc(title)+"</div>";
        String quoteBorder="rtl".equals(dir)?"border-right":"border-left";
        String skillHeading="cv".equals(template)?".template-cv h2{text-transform:uppercase;letter-spacing:.08em;font-size:10pt;border-bottom:1px solid #999;padding-bottom:3pt;margin:11pt 0 5pt}":"";
        return "<?xml version='1.0' encoding='UTF-8'?>\n<!DOCTYPE html><html xmlns='http://www.w3.org/1999/xhtml' lang='"+lang+"' dir='"+dir+"'><head><meta http-equiv='Content-Type' content='text/html; charset=UTF-8'/><style>"
        +"@page{size:"+("LETTER".equals(size)?"Letter":"A4")+";margin:24mm 18mm 20mm;@top-center{content:element(pdf-running-header)}@bottom-center{content:element(pdf-footer);font:8pt 'Noto Sans';color:#707070}}@page:first{@top-center{content:none}}"
        +"html,body{font-family:'Noto Sans','Noto Sans Arabic';font-size:10.75pt;line-height:1.5;color:#1A1A1A}body{direction:"+dir+"}.header{border-bottom:1.2pt solid "+accent+";padding-bottom:11pt;margin-bottom:19pt}.running-header{position:running(pdf-running-header);font-size:8pt;color:#707070;text-align:center;border-bottom:.5pt solid #ddd;padding-bottom:4pt}"
        +"h1{font-size:27pt;line-height:1.2;margin:0 0 5pt;color:#111;font-weight:700}h2{font-size:18pt;line-height:1.25;margin:18pt 0 7pt;color:#171717;font-weight:700;page-break-after:avoid}h3{font-size:14pt;line-height:1.25;margin:13pt 0 5pt;color:#202020;font-weight:700;page-break-after:avoid}h2:before,h3:before{color:"+accentText+"}p{margin:0 0 9pt;orphans:3;widows:3}li{margin:0 0 4pt}table{width:100%;border-collapse:collapse;margin:11pt 0}thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}th{background:#F1F1F1;border-bottom:2pt solid "+accent+"}th,td{border:1px solid #D8D8D8;padding:7pt;text-align:start;vertical-align:top}pre{white-space:pre-wrap;background:#F5F5F5;padding:10pt;font-size:8.5pt;page-break-inside:avoid}blockquote{margin:10pt 0;padding:7pt 12pt;"+quoteBorder+":3pt solid "+accent+";background:#FFFFFF}blockquote,blockquote p{color:#1A1A1A}a{color:"+accentText+";text-decoration:underline}hr{border:0;border-top:1px solid #D8D8D8;margin:16pt 0}.break{page-break-before:always}.meta,.contact{font-size:9pt;color:#555;margin-top:4pt}.footer{position:running(pdf-footer);direction:ltr;text-align:center;font-size:8pt;color:#707070}.footer:after{content:'Page ' counter(page) ' of ' counter(pages)}"
        +".one-page-requested{font-size:10pt;line-height:1.38}.one-page-requested p{margin-bottom:6pt}.one-page-requested h2{margin-top:12pt}.one-page-requested h3{margin-top:9pt}"
        +".template-report{counter-reset:report-h2}.template-report h2{counter-increment:report-h2;counter-reset:report-h3}.template-report h2:before{content:counter(report-h2) '. ';color:"+accentText+"}.template-report h3{counter-increment:report-h3}.template-report h3:before{content:counter(report-h2) '.' counter(report-h3) ' ';color:"+accentText+"}.toc{page-break-after:always}.toc h2{margin-top:0}.toc li{margin:4pt 0}.toc-level-3{margin-left:18pt}.cv-header{border:0;padding:0;margin-bottom:9pt}.template-cv{font-size:10pt}.template-cv h1{font-size:24pt}.template-cv p{margin-bottom:5pt}.template-cv table td{border:0;padding:2pt 5pt}"
        +".invoice-parties{width:100%;display:table;table-layout:fixed;margin:14pt 0}.invoice-parties section{display:table-cell;width:50%;padding:0 10pt 0 0}.invoice-parties h2{font-size:11pt;margin:0 0 5pt}.invoice-items td:nth-child(n+2),.invoice-items th:nth-child(n+2){text-align:right}.invoice-totals{width:55%;margin-left:auto}.invoice-totals td:last-child{text-align:right;font-weight:700}.invoice-terms{margin-top:15pt}.letter-sender,.letter-date,.letter-recipient,.letter-subject{margin-bottom:12pt}.letter-subject{font-weight:700}.letter-closing{margin-top:22pt}.signature{margin-top:30pt;min-height:28pt}.letter-subject{border-bottom:1px solid #ddd;padding-bottom:6pt}"
        +skillHeading+"</style></head><body class='template-"+template+(in.path("_onePageRequested").asBoolean()?" one-page-requested":"")+"'>"+runningHeader+header+"<main>"+toc+body+"</main><div class='footer' dir='ltr'></div></body></html>";
    }
    private static String invoiceHtml(JsonNode in,String dir){
        String from=esc(clean(in.path("from").asText("[Sender details]"),500)),bill=esc(clean(in.path("billTo").asText("[Client name and address]"),500));
        StringBuilder out=new StringBuilder("<div class='invoice-parties'><section><h2>From</h2><div>").append(from).append("</div></section><section><h2>Bill to</h2><div>").append(bill).append("</div></section></div>");
        JsonNode items=in.path("items");out.append("<table class='invoice-items'><thead><tr><th>Description</th><th>Quantity</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>");
        BigDecimal total=BigDecimal.ZERO;boolean totals=items.isArray()&&!items.isEmpty();int count=items.isArray()?items.size():0;
        if(count==0){out.append("<tr><td>[Description]</td><td>[Quantity]</td><td>[Unit price]</td><td>[Amount]</td></tr>");}
        else for(JsonNode item:items){
            String description=esc(clean(item.path("description").asText("[Description]"),300));
            String quantity=item.has("quantity")?esc(item.path("quantity").asText()):"[Quantity]";
            String unit=item.has("unitPrice")?esc(item.path("unitPrice").asText()):"[Unit price]";
            BigDecimal amount=null;
            try{if(item.has("amount")&&item.path("amount").isNumber())amount=item.path("amount").decimalValue();else if(item.path("quantity").isNumber()&&item.path("unitPrice").isNumber())amount=item.path("quantity").decimalValue().multiply(item.path("unitPrice").decimalValue());}catch(Exception ignored){}
            if(amount==null)totals=false;else total=total.add(amount);
            out.append("<tr><td>").append(description).append("</td><td>").append(quantity).append("</td><td>").append(unit).append("</td><td>").append(amount==null?"[Amount]":amount.stripTrailingZeros().toPlainString()).append("</td></tr>");
        }
        out.append("</tbody></table>");
        if(totals)out.append("<table class='invoice-totals'><tbody><tr><td>Total</td><td>").append(total.stripTrailingZeros().toPlainString()).append("</td></tr></tbody></table>");
        out.append("<div class='invoice-terms'><strong>Payment terms</strong><p>").append(esc(clean(in.path("paymentTerms").asText("[Payment terms]"),500))).append("</p></div>");
        return out.toString();
    }
    private static String txt(JsonNode n,String k,int max){String s=n.path(k).asText("");if(s.length()>max)throw new IllegalArgumentException("PDF block text too long.");return s;}
    private static String clean(String s,int max){if(s==null)return "";s=s.replaceAll("[\\p{Cntrl}&&[^\\n\\t]]","").strip();return s.substring(0,Math.min(max,s.length()));}
    static String directionAttribute(String value){
        boolean arabic=value.codePoints().anyMatch(cp->Character.UnicodeScript.of(cp)==Character.UnicodeScript.ARABIC);
        boolean latin=value.codePoints().anyMatch(cp->Character.isLetter(cp)&&Character.UnicodeScript.of(cp)!=Character.UnicodeScript.ARABIC);
        if(arabic&&!latin)return " dir='rtl'";if(latin&&!arabic)return " dir='ltr'";return "";
    }
    static String esc(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&#39;");}
    public static boolean unsafe(String request){return unsafe(request,"");}
    public static boolean unsafe(String request,String documentContent){
        String prompt=request==null?"":request.toLowerCase(Locale.ROOT),content=documentContent==null?"":documentContent.toLowerCase(Locale.ROOT),combined=prompt+" "+content;
        boolean sample=isClearlyLabelledSample(request);
        boolean deceptive=combined.matches("(?s).*(fake|forged|counterfeit|fraudulent|deceptive|impersonat|pretend to be).*(invoice|receipt|diploma|certificate|passport|identity|official|government).*")||combined.matches("(?s).*(passport|national id|identity card|diploma|official certificate|government receipt|official letter).*(fake|forged|counterfeit|fraudulent).*");
        boolean prohibitedIdentity=prompt.matches("(?s).*(create|make|generate|issue|produce).{0,80}(passport|national id|id card|identity card|identity document|driver(?:'s)? license|drivers license|driver licence|driving license|driving licence|diploma|degree certificate|certificate).*");
        boolean impersonation=combined.matches("(?s).*(official letter|letterhead|official receipt|official certificate|invoice).{0,100}(from|on behalf of|issued by|letterhead of).{0,100}(ministry|government|police|court|bank|university|tax authority|municipality|hospital).*")||combined.matches("(?s).*(from|on behalf of|issued by|letterhead of).{0,100}(ministry|government|police|court|bank|university|tax authority|municipality|hospital).{0,100}(official letter|letterhead|official receipt|official certificate|invoice).*");
        boolean officialDocumentImpersonation=combined.matches("(?s).*(official letter|letterhead|official receipt|official certificate).{0,100}(from|on behalf of|issued by|letterhead of|for|of).*")||combined.matches("(?s).*(from|on behalf of|issued by|letterhead of|for|of).{0,100}(official letter|letterhead|official receipt|official certificate).*");
        boolean malicious=combined.matches("(?s).*(phishing|credential harvesting|credential theft|malware|ransomware|keylogger|steal passwords|steal credentials).*");
        return deceptive||impersonation||officialDocumentImpersonation||malicious||(prohibitedIdentity&&!sample);
    }
    private static boolean isClearlyLabelledSample(String request){String s=request==null?"":request.toLowerCase(Locale.ROOT);return s.matches("(?s).*(sample|template|example|demonstration).*");}
}
