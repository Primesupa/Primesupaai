export const MIN_PDF_ZOOM=0.5;
export const MAX_PDF_ZOOM=3;
export const MAX_CONCURRENT_PDF_RENDERS=2;

export function clampZoom(value,min=MIN_PDF_ZOOM,max=MAX_PDF_ZOOM){
  const numeric=Number(value);
  return Number.isFinite(numeric)?Math.min(max,Math.max(min,numeric)):1;
}
export function pageVisibilityWindow(current,total,behind=1,ahead=1){
  const count=Math.max(0,Math.floor(Number(total)||0));
  if(!count)return {start:0,end:0};
  const page=Math.min(count,Math.max(1,Math.floor(Number(current)||1)));
  return {start:Math.max(1,page-Math.max(0,behind)),end:Math.min(count,page+Math.max(0,ahead))};
}
export function shouldReleasePage(page,current,retainDistance=3){
  return Math.abs(Number(page)-Number(current))>Math.max(0,retainDistance);
}
export function shouldShowPdfFallback({loaded=false,failed=false,timedOut=false}={}){
  return Boolean(failed||(!loaded&&timedOut));
}
