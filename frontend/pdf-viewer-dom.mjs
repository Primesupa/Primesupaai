export const $=(selector,root)=>{
  const element=root?.querySelector(selector);
  if(!element)throw new Error("PDF viewer element "+selector+" not found");
  return element;
};
export function resolveViewerElements(root){
  return {
    scroll:$("#pdfViewerScroll",root),pagesHost:$("#pdfViewerPages",root),thumbs:$("#pdfViewerThumbnails",root),
    loading:$("#pdfViewerLoading",root),errorPanel:$("#pdfViewerError",root),progress:$("#pdfViewerProgress",root),
    pageInput:$("#pdfViewerPageInput",root),pageTotal:$("#pdfViewerPageTotal",root),live:$("#pdfViewerLive",root),
    controls:$("#pdfViewerControls",root),rail:$("#pdfViewerRail",root)
  };
}
