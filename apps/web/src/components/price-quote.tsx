"use client";
import {useRef,useState} from "react";
import {api} from "@/lib/api";
import type {Item,OrderLine} from "./market";
import {egp,estimateText,parseEgp,summarizeEstimates} from "./pricing";

async function receiptJpeg(file:File) {
  if(file.size>15*1024*1024 || !file.type.startsWith("image/")) throw new Error("Invalid photo");
  const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);
  });
  const img=new Image();img.src=data;await img.decode();
  if(!img.width||!img.height)throw new Error("Invalid photo");
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Could not read photo");
  for(const limit of [1800,1500,1200,900]){
    const ratio=Math.min(1,limit/Math.max(img.width,img.height));
    canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const result=canvas.toDataURL("image/jpeg",.76).split(",")[1];
    if(result&&result.length<=600000)return result;
  }
  throw new Error("Photo too large");
}
export function PriceQuote({item,ar,driver,refresh}:{item:Item;ar:boolean;driver:boolean;refresh:()=>void}){
  const t=(a:string,e:string)=>ar?a:e;
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const photo=useRef<HTMLInputElement>(null);
  if(!item.trip||item.cancelledAt)return null;
  const direct=item.orderMode==="DIRECT";
  const summary=summarizeEstimates(item.lines??[]);
  const final=direct?item.actualProductsPiasters:item.quotedProductPiasters;
  const fee=direct?item.actualDeliveryPiasters:item.deliveryFeePiasters;
  const hasTotal=final!=null&&fee!=null;
  const canEdit=direct&&driver&&item.assigned&&!item.done;
  if(!direct&&!hasTotal)return null;
  async function save(action:string,body:object) {
    setBusy(true);setError("");
    try{await api("egypt/trips/"+item.trip+"/"+action,{method:"POST",body:JSON.stringify(body)});refresh();return true;}
    catch{setError(t("تعذر الحفظ. حدّث الطلب وحاول مرة أخرى.","Could not save. Refresh and try again."));return false;}
    finally{setBusy(false)}
  }
  return <section className="quote-panel">
    <h3>{t("الحساب والفواتير","Bill & receipts")}</h3>
    <div className="quote-row"><span>{summary.unknownCount?t("تقدير المنتجات المسعّرة فقط","Estimated priced items only"):t("السعر التقريبي للمنتجات","Estimated products subtotal")}</span><strong>{summary.knownCount?estimateText(summary.knownSubtotal,!!summary.fromCount,ar):t("غير محدد","Unknown")}</strong></div>
    {!!summary.unknownCount&&<small>{summary.unknownCount} {t("منتج بدون سعر تقديري","item(s) without an estimate")}</small>}
    {hasTotal?<><div className="quote-row"><span>{direct?t("قيمة الفواتير الفعلية","Actual receipts total"):t("السعر المسجّل سابقًا","Previously recorded price")}</span><strong>{egp(final!,ar)}</strong></div>
      <div className="quote-row"><span>{t("رسوم التوصيل","Delivery fee")}</span><strong>{egp(fee!,ar)}</strong></div>
      <div className="quote-row quote-total"><span>{t("الإجمالي عند الاستلام","Total on delivery")}</span><strong>{egp(final!+fee!,ar)}</strong></div></>:
      <><div className="quote-row"><span>{t("التوصيل","Delivery")}</span><strong>{t("يُحدد عند تأكيد الطلب","Set on order confirmation")}</strong></div>
      <p>{t("الحساب حسب الفاتورة الفعلية بعد الشراء. الدفع عند الاستلام.","The final amount follows the actual purchase receipts. Pay on delivery.")}</p></>}
    {!!item.receiptIds?.length&&<div className="receipt-list">{item.receiptIds.map((id,i)=><a key={id} target="_blank" rel="noreferrer" href={"/api/egypt/trips/"+item.trip+"/receipts/"+id}>
      <img alt={t("صورة الفاتورة","Receipt photo")+" "+(i+1)} loading="lazy" src={"/api/egypt/trips/"+item.trip+"/receipts/"+id}/><span>{t("فاتورة","Receipt")} {i+1}</span></a>)}</div>}
    {canEdit&&<>
      <details open={!hasTotal} key={String(item.actualPriceAt)}>
        <summary>{hasTotal?t("تعديل الحساب الفعلي","Edit actual bill"):t("تسجيل الحساب بعد الشراء","Record bill after shopping")}</summary>
        <form className="quote-form" onSubmit={e=>{
          e.preventDefault();
          try{const f=new FormData(e.currentTarget);const productTotalPiasters=parseEgp(f.get("products")),deliveryFeePiasters=parseEgp(f.get("delivery"));if(productTotalPiasters==null||deliveryFeePiasters==null)throw new Error();void save("actual-price",{productTotalPiasters,deliveryFeePiasters});}
          catch{setError(t("أدخل إجمالي الفواتير ورسوم التوصيل بالجنيه.","Enter both EGP amounts."))}
        }}>
          <label>{t("إجمالي الفواتير (ج.م)","Receipts total (EGP)")}<input required name="products" type="number" min="0" max="1000000" step=".01" defaultValue={final!=null?String(final/100):""}/></label>
          <label>{t("رسوم التوصيل (ج.م)","Delivery fee (EGP)")}<input required name="delivery" type="number" min="0" max="1000000" step=".01" defaultValue={fee!=null?String(fee/100):""}/></label>
          <button disabled={busy}>{t("حفظ الحساب للعميل","Save bill for customer")}</button>
        </form>
      </details>
      {(item.receiptIds?.length??0)<10&&<div className="quote-form">
        <label>{t("إضافة صورة فاتورة","Add receipt photo")}<input ref={photo} type="file" accept="image/*" capture="environment" disabled={busy}/></label>
        <button disabled={busy} onClick={async()=>{const file=photo.current?.files?.[0];if(!file){setError(t("اختر صورة الفاتورة أولًا","Choose a receipt photo"));return}
          setBusy(true);setError("");
          try{const image=await receiptJpeg(file);if(await save("receipts",{image})&&photo.current)photo.current.value="";}
          catch{setError(t("تعذر قراءة الصورة. جرّب صورة JPEG واضحة.","Unable to read photo. Try a clear JPEG."));}
          finally{setBusy(false)}
        }}>{t("رفع الفاتورة","Upload receipt")}</button>
      </div>}
    </>}
    {error&&<small role="alert">{error}</small>}
  </section>;
}
export function CancelOrder({item,ar,admin,refresh}:{item:Item;ar:boolean;admin:boolean;refresh:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const t=(a:string,e:string)=>ar?a:e;
  if(!item.trip||item.done||item.cancelledAt||item.shoppingAt||item.departedAt||item.actualPriceAt||(!admin&&item.assigned))return null;
  return <div className="cancel-order">
    <button className="danger" disabled={busy} onClick={async()=>{
      if(!confirm(admin&&item.assigned?t("تأكد من إبلاغ المندوب قبل الإلغاء. هل تريد الإلغاء؟","Contact the assigned driver before cancelling. Cancel?"):t("هل تريد إلغاء الطلب؟","Cancel this order?")))return;
      setBusy(true);setError("");
      try{await api("egypt/trips/"+item.trip+"/cancel",{method:"POST"});refresh()}
      catch{setError(t("لم يعد الإلغاء متاحًا. حدّث الطلب.","Cancellation no longer available. Refresh orders."))}
      finally{setBusy(false)}
    }}>{t("إلغاء الطلب","Cancel order")}</button>{error&&<small role="alert">{error}</small>}
  </div>;
}
export function Availability({item,line,ar,driver,refresh}:{item:Item;line:OrderLine;ar:boolean;driver:boolean;refresh:()=>void}){
  const t=(a:string,b:string)=>ar?a:b;
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const [status,setStatus]=useState(line.availabilityStatus??"REQUESTED"),[replacement,setReplacement]=useState(line.substituteTitle??"");
  const editable=driver&&item.orderMode==="DIRECT"&&item.assigned&&!item.cancelledAt&&!item.done&&!item.departedAt&&!item.actualPriceAt&&line.productId;
  const state=line.availabilityStatus;
  return <div className="availability-edit">
    {state==="OMITTED"&&<strong className="notice">{t("غير متوفر · تم الحذف","Unavailable · Omitted")}</strong>}
    {state==="SUBSTITUTED"&&<strong>{t("البديل: ","Substitute: ")}{line.substituteTitle}</strong>}
    {editable&&<details>
      <summary>{t("حالة توفر المنتج","Item availability")}</summary>
      <form className="quote-form" onSubmit={async e=>{
        e.preventDefault();setBusy(true);setError("");
        try{await api("egypt/trips/"+item.trip+"/items/"+encodeURIComponent(line.productId!),{method:"POST",body:JSON.stringify({status,...(status==="SUBSTITUTED"?{substituteTitle:replacement}:{} )})});refresh();}
        catch{setError(t("تعذر تحديث المنتج.","Could not update item."))}finally{setBusy(false)}
      }}>
        <select aria-label={t("حالة المنتج","Item status")} value={status} onChange={e=>setStatus(e.target.value as typeof status)} disabled={busy}>
          <option value="REQUESTED">{t("المنتج الأصلي","Original item")}</option><option value="OMITTED">{t("غير متوفر · حذف","Unavailable · Omit")}</option>
          {item.substitutionPolicy!=="REMOVE"&&<option value="SUBSTITUTED">{t("شراء بديل","Buy substitute")}</option>}
        </select>
        {status==="SUBSTITUTED"&&<><label>{t("اسم البديل","Substitute name")}<input value={replacement} onChange={e=>setReplacement(e.target.value)} required minLength={2} maxLength={200}/></label>
          <small>{item.substitutionPolicy==="CALL"?t("اتصل بالعميل قبل الشراء.","Call the customer before buying."):t("اختر منتجًا مماثلًا بسعر قريب.","Choose a similar product at a comparable price.")}</small></>}
        <button disabled={busy}>{t("حفظ الحالة","Save status")}</button>{error&&<small role="alert">{error}</small>}
      </form>
    </details>}
  </div>;
}
