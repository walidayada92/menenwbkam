"use client";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
export type Settings = {acceptingOrders:boolean;areaAr:string;areaEn:string;hoursAr?:string|null;hoursEn?:string|null;supportPhone?:string|null};
export function useServiceSettings() {
  const [settings,setSettings]=useState<Settings>();
  useEffect(()=>{
    let alive=true;
    const refresh=()=>api<Settings>("egypt/settings").then(s=>{if(alive)setSettings(s)}).catch(()=>{});
    void refresh();
    const timer=setInterval(refresh,60000);
    return ()=>{alive=false;clearInterval(timer)};
  },[]);
  return settings;
}
export function ServiceNotice({settings,ar}:{settings?:Settings;ar:boolean}) {
  if(!settings)return null;
  const hours=ar?settings.hoursAr:settings.hoursEn;
  return <div className="service-notice">
    <span>{settings.acceptingOrders?(ar?"التوصيل في ":"Delivery in ")+(ar?settings.areaAr:settings.areaEn):(ar?"الطلبات متوقفة مؤقتًا":"Orders temporarily paused")}</span>
    {hours&&<small>{hours}</small>}
    {settings.supportPhone&&<a href={"https://wa.me/20"+settings.supportPhone.slice(1)} target="_blank" rel="noreferrer">{ar?"خدمة العملاء · واتساب":"Customer support · WhatsApp"}</a>}
  </div>;
}
export function ServiceAdmin({ar}:{ar:boolean}) {
  const s=useServiceSettings();
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const t=(a:string,b:string)=>ar?a:b;
  if(!s)return null;
  return <details className="service-admin">
    <summary>{t("إعدادات التوصيل وخدمة العملاء","Delivery & support settings")}</summary>
    <form className="quote-form" key={JSON.stringify(s)} onSubmit={async e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      setBusy(true);setMessage("");
      try{await api("egypt/settings",{method:"POST",body:JSON.stringify({
        acceptingOrders:f.get("acceptingOrders")==="on",areaAr:f.get("areaAr"),areaEn:f.get("areaEn"),
        hoursAr:f.get("hoursAr"),hoursEn:f.get("hoursEn"),supportPhone:f.get("supportPhone")
      })});setMessage(t("تم حفظ الإعدادات","Settings saved"))}
      catch{setMessage(t("تعذر الحفظ. راجع رقم الموبايل.","Could not save. Check the phone number."))}
      finally{setBusy(false)}
    }}>
      <label className="toggle"><input type="checkbox" name="acceptingOrders" defaultChecked={s.acceptingOrders}/>{t("استقبال طلبات جديدة","Accept new orders")}</label>
      <label>{t("مناطق التوصيل بالعربية","Service area in Arabic")}<input required name="areaAr" maxLength={150} defaultValue={s.areaAr}/></label>
      <label>{t("مناطق التوصيل بالإنجليزية","Service area in English")}<input required name="areaEn" maxLength={150} defaultValue={s.areaEn}/></label>
      <label>{t("مواعيد التوصيل بالعربية","Delivery hours in Arabic")}<input name="hoursAr" maxLength={150} defaultValue={s.hoursAr??""}/></label>
      <label>{t("مواعيد التوصيل بالإنجليزية","Delivery hours in English")}<input name="hoursEn" maxLength={150} defaultValue={s.hoursEn??""}/></label>
      <label>{t("رقم واتساب خدمة العملاء","Support WhatsApp number")}<input type="tel" name="supportPhone" defaultValue={s.supportPhone??""}/></label>
      <small>{t("المواعيد للعرض؛ أوقف استقبال الطلبات خارج وقت التشغيل.","Hours are displayed to buyers; pause orders outside operating hours.")}</small>
      <button disabled={busy}>{t("حفظ الإعدادات","Save settings")}</button>
      {message&&<small role="status">{message}</small>}
    </form>
  </details>;
}
