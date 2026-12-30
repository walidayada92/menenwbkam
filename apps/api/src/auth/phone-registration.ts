import { prisma } from '@menenwbkam/database';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { ConflictException, ServiceUnavailableException, UnauthorizedException, HttpException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { PhoneRegistration } from './auth.dto';

function config() {
  const token=process.env.WHATSAPP_ACCESS_TOKEN,numberId=process.env.WHATSAPP_PHONE_NUMBER_ID,template=process.env.WHATSAPP_OTP_TEMPLATE,secret=process.env.PHONE_OTP_SECRET,version=process.env.WHATSAPP_GRAPH_VERSION,language=process.env.WHATSAPP_OTP_LANGUAGE||'ar';
  if (!token||!numberId||!/^\d+$/.test(numberId)||!template||!secret||secret.length<32||!version||!/^v\d+\.\d+$/.test(version)) return null;
  return {token,numberId,template,secret,version,language};
}
export function phoneRegistrationEnabled(){return config()!==null;}
function digest(secret:string,phone:string,code:string) {return createHmac('sha256',secret).update(phone+':'+code).digest('hex');}
function phoneVariants(phone:string){return [phone,'+20'+phone.slice(1),'20'+phone.slice(1),'0020'+phone.slice(1)];}
export async function sendPhoneCode(phone:string,clientKey:string){
  const cfg=config();if(!cfg)throw new ServiceUnavailableException('Phone verification is not configured');
  const code=String(randomInt(100000,1000000));
  const now=new Date(),hourAgo=new Date(now.getTime()-3600000),dayAgo=new Date(now.getTime()-86400000);
  // Reserve message allowance before sending; limits work across serverless instances.
  const reserved=await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('egypt-whatsapp-otp',0))`;
    await tx.egyptOtpSend.deleteMany({where:{createdAt:{lt:new Date(now.getTime()-172800000)}}});
    await tx.egyptPhoneChallenge.deleteMany({where:{expiresAt:{lt:hourAgo}}});
    const [phoneCount,clientCount,dayCount,recent]=await Promise.all([
      tx.egyptOtpSend.count({where:{phone,createdAt:{gte:hourAgo}}}),
      tx.egyptOtpSend.count({where:{clientKey,createdAt:{gte:hourAgo}}}),
      tx.egyptOtpSend.count({where:{createdAt:{gte:dayAgo}}}),
      tx.egyptOtpSend.findFirst({where:{phone,createdAt:{gte:new Date(now.getTime()-60000)}}})
    ]);
    if(phoneCount>=3||clientCount>=10||dayCount>=100||recent)return false;
    await tx.egyptOtpSend.create({data:{phone,clientKey}});
    await tx.egyptPhoneChallenge.upsert({where:{phone},create:{phone,digest:digest(cfg.secret,phone,code),expiresAt:new Date(now.getTime()+300000)},update:{digest:digest(cfg.secret,phone,code),expiresAt:new Date(now.getTime()+300000),attempts:0}});
    return true;
  });
  if(!reserved)throw new HttpException('Please wait before requesting another code',429);
  // Only an official, approved authentication COPY_CODE template is supported.
  // Never log a message token, code, or provider response.
  try{
    const result=await fetch('https://graph.facebook.com/'+cfg.version+'/'+cfg.numberId+'/messages',{
      method:'POST',headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},
      body:JSON.stringify({messaging_product:'whatsapp',to:'20'+phone.slice(1),type:'template',
        template:{name:cfg.template,language:{code:cfg.language},components:[
          {type:'body',parameters:[{type:'text',text:code}]},
          {type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:code}]}
        ]}}),signal:AbortSignal.timeout(12000)
    });
    if(!result.ok)throw new Error('Provider rejected message');
  }catch{
    await prisma.egyptPhoneChallenge.deleteMany({where:{phone,digest:digest(cfg.secret,phone,code)}});
    throw new ServiceUnavailableException('Could not send WhatsApp verification code');
  }
  return {sent:true};
}
export async function registerPhone(data:PhoneRegistration){
  const cfg=config();if(!cfg)throw new ServiceUnavailableException('Phone verification is not configured');
  const result=await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'phone:'+data.phone},0))`;
    await tx.$queryRaw`SELECT phone FROM "EgyptPhoneChallenge" WHERE phone=${data.phone} FOR UPDATE`;
    const challenge=await tx.egyptPhoneChallenge.findUnique({where:{phone:data.phone}});
    if(!challenge||challenge.expiresAt<=new Date()||challenge.attempts>=5)return 'invalid';
    const actual=Buffer.from(challenge.digest,'hex'),candidate=Buffer.from(digest(cfg.secret,data.phone,data.code),'hex');
    if(actual.length!==candidate.length||!timingSafeEqual(actual,candidate)){
      await tx.egyptPhoneChallenge.update({where:{phone:data.phone},data:{attempts:{increment:1}}});
      return 'invalid';
    }
    await tx.egyptPhoneChallenge.delete({where:{phone:data.phone}});
    const existing=await tx.user.findFirst({where:{phone:{in:phoneVariants(data.phone)}}});
    if(existing)return 'exists';
    const passwordHash=await bcrypt.hash(data.password,12);
    await tx.user.create({data:{name:data.name.trim(),email:'phone-'+data.phone+'@mobile.menenwbkam.invalid',phone:data.phone,passwordHash,role:'BUYER',isVerified:true}});
    return 'created';
  });
  if(result==='invalid')throw new UnauthorizedException('Invalid or expired code');
  if(result==='exists')throw new ConflictException('Account already registered');
  return {created:true};
}
export async function verifiedPhoneEmail(phone:string) {
  const user=await prisma.user.findFirst({where:{phone:{in:phoneVariants(phone)},role:'BUYER',isVerified:true},select:{email:true}});
  if(!user)throw new UnauthorizedException('Invalid credentials');
  return user.email;
}
