"use client";
import {useEffect,useRef,useState} from "react";
import {api} from "@/lib/api";
type Update={id:string;kind:string;createdAt:string;trip:string;orderId:string};
const labels:Record<string,[string,string]>={PLACED:["طلب جديد","New order"],ACCEPTED:["تم قبول الطلب","Order accepted"],SHOPPING:["المندوب بدأ الشراء","Shopping started"],ITEM_UPDATED:["تحديث توفر منتج","Item availability updated"],ACTUAL_PRICE:["تم تسجيل الحساب الفعلي","Actual bill recorded"],RECEIPT:["تم رفع فاتورة","Receipt uploaded"],DEPARTED:["الطلب في الطريق","Order on the way"],COMPLETED:["تم التسليم","Delivered"],CANCELLED:["تم إلغاء الطلب","Order cancelled"]};
export function OrderNotifications({ar,userId}:{ar:boolean;userId:string}){
  const [rows,setRows]=useState<Update[]>([]),[seen,setSeen]=useState<string[]>([]),[message,setMessage]=useState("");
  const previous=useRef<string[]>([]),loaded=useRef(false);
  const storage="egypt-updates:"+userId;
  useEffect(()=>{
    try{const ids=JSON.parse(localStorage.getItem(storage)||"[]");if(Array.isArray(ids))setSeen(ids)}catch{}
    let active=true;
    const refresh=()=>api<Update[]>("egypt/notifications").then(next=>{
      if(!active)return;
      if(loaded.current){
        const newest=next.find(row=>!previous.current.includes(row.id));
        if(newest)setMessage((labels[newest.kind]??["تم تحديث طلب","Order updated"])[ar?0:1]);
      }
      loaded.current=true;previous.current=next.map(row=>row.id);setRows(next);
    }).catch(()=>{});
    void refresh();const timer=setInterval(refresh,20000);
    return()=>{active=false;clearInterval(timer)};
  },[storage,ar]);
  const unread=rows.filter(r=>!seen.includes(r.id)).length;
  return <details className="order-notifications" onToggle={e=>{if(e.currentTarget.open)setMessage("")}}>
    <summary><span aria-hidden="true">🔔</span> {ar?"الإشعارات":"Notifications"} {unread>0&&<b>{unread}</b>}</summary>
    {message&&<span role="status">{message}</span>}
    {rows.length>0?<><button type="button" className="mark-read" onClick={()=>{
      const next=rows.map(r=>r.id);setSeen(next);try{localStorage.setItem(storage,JSON.stringify(next))}catch{}
    }}>{ar?"تحديد الكل كمقروء":"Mark all read"}</button>
    <div className="notification-feed">{rows.map(row=><a key={row.id} href={(ar?"/ar":"/en")+"/delivery-orders#order-"+row.trip} className={!seen.includes(row.id)?"unread":undefined}>
      <strong>{(labels[row.kind]??["تحديث الطلب","Order update"])[ar?0:1]}</strong><small>#{row.orderId.slice(0,8)} · {new Date(row.createdAt).toLocaleString(ar?"ar-EG":"en-EG",{dateStyle:"short",timeStyle:"short",timeZone:"Africa/Cairo"})}</small>
    </a>)}</div></>:<p>{ar?"لا توجد إشعارات بعد.":"No notifications yet."}</p>}
  </details>;
}
