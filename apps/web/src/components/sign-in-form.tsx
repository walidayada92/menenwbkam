"use client";
import {useEffect,useState} from "react";
import {api,ApiError} from "@/lib/api";
type Session={user:{role:string}};
export function SignInForm({ar,onLogin}:{ar:boolean;onLogin:()=>void}){
  const t=(a:string,b:string)=>ar?a:b;
  const [mode,setMode]=useState<"email"|"phone"|"register">("email"),[enabled,setEnabled]=useState(false);
  const [phone,setPhone]=useState(""),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
  useEffect(()=>{api<{enabled:boolean}>("auth/phone-registration").then(r=>setEnabled(r.enabled)).catch(()=>{})},[]);
  function switchMode(next:typeof mode){setMode(next);setError("");setMessage("");setSent(false)}
  async function sendCode(){
    setBusy(true);setError("");setMessage("");
    try{await api("auth/phone-code",{method:"POST",body:JSON.stringify({phone})});setSent(true);setMessage(t("تم إرسال كود التحقق على واتساب.","A verification code was sent via WhatsApp."))}
    catch(e){setError(e instanceof ApiError&&e.status===429?t("انتظر قبل طلب كود جديد.","Wait before requesting another code."):t("تعذر إرسال الكود. راجع رقم الموبايل وحاول مرة أخرى.","Could not send the code. Check your mobile number."))}
    finally{setBusy(false)}
  }
  return <form key={mode} onSubmit={async e=>{
    e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);setError("");setMessage("");
    try{
      if(mode==="register")await api("auth/phone-register",{method:"POST",body:JSON.stringify({phone,code:data.code,name:data.name,password:data.password})});
      const {user}=await api<Session>(mode==="email"?"auth/login":"auth/phone-login",{method:"POST",body:JSON.stringify(mode==="email"?{email:data.email,password:data.password}:{phone,password:data.password})});
      if(["BUYER","ADMIN","DELIVERY"].includes(user.role))onLogin();else throw new Error("Unsupported account");
    }catch(error){
      setError(mode==="register"?(error instanceof ApiError&&error.status===409?t("الرقم مسجل بالفعل. سجل الدخول.","Number already registered. Sign in."):t("تعذر إنشاء الحساب. راجع الكود وكلمة المرور.","Could not register. Check your code and password.")):t("تعذر تسجيل الدخول. راجع بياناتك.","Sign-in failed. Check credentials."));
    }finally{setBusy(false)}
  }}>
    <h1>{mode==="register"?t("إنشاء حساب بالموبايل","Create mobile account"):t("تسجيل الدخول","Sign in")}</h1>
    <div className="auth-modes">
      <button type="button" aria-pressed={mode==="phone"} disabled={busy} onClick={()=>switchMode("phone")}>{t("رقم الموبايل","Mobile")}</button>
      <button type="button" aria-pressed={mode==="email"} disabled={busy} onClick={()=>switchMode("email")}>{t("البريد الإلكتروني","Email")}</button>
    </div>
    {mode==="email"?<label>{t("البريد الإلكتروني","Email")}<input name="email" type="email" autoComplete="username" required/></label>:
      <label>{t("رقم الموبايل المصري","Egyptian mobile number")}<input name="phone" type="tel" autoComplete="tel" value={phone} onChange={e=>{setPhone(e.target.value);setSent(false);setMessage("")}} required placeholder="01xxxxxxxxx" dir="ltr"/></label>}
    {mode==="register"&&<><button type="button" disabled={busy||!phone.trim()} onClick={sendCode}>{sent?t("إعادة إرسال الكود","Resend code"):t("إرسال كود واتساب","Send WhatsApp code")}</button>
    <label>{t("كود التحقق","Verification code")}<input name="code" inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={6}/></label>
    <label>{t("الاسم","Name")}<input name="name" required minLength={2} maxLength={100} autoComplete="name"/></label></>}
    <label>{t("كلمة المرور","Password")}<input name="password" type="password" autoComplete={mode==="register"?"new-password":"current-password"} required minLength={mode==="register"?10:1} maxLength={72}/></label>
    {mode==="register"&&<small>{t("كلمة المرور ١٠ أحرف على الأقل. الكود صالح لمدة ٥ دقائق.","At least 10 characters. Code expires in 5 minutes.")}</small>}
    <button disabled={busy||(mode==="register"&&!sent)}>{mode==="register"?t("إنشاء الحساب","Create account"):t("دخول","Sign in")}</button>
    {enabled&&mode!=="register"&&<button className="register-link" type="button" onClick={()=>switchMode("register")} disabled={busy}>{t("مستخدم جديد؟ إنشاء حساب بالموبايل","New user? Create a mobile account")}</button>}
    {enabled&&mode==="register"&&<button className="register-link" type="button" onClick={()=>switchMode("phone")} disabled={busy}>{t("عندي حساب بالفعل","I already have an account")}</button>}
    {message&&<span role="status">{message}</span>}{error&&<span role="alert">{error}</span>}
  </form>;
}
