import {active,by,month,end,shift,today,format,scope,type Book,type Entry} from "../domain/model.js"
import {customer,dues,type Ledger} from "../domain/accounting.js"
import {normalize} from "../domain/query.js"
import type {Intent} from "./cloudflare.js"
import type {Part,Reference} from "../domain/chat.js"
export class Clarify extends Error{}
export function requireDetail(ok:unknown,message:string):asserts ok {if(!ok)throw new Clarify(message)}
const clean=(s:string)=>normalize(s).replace(/^(شركه|مؤسسه|مستودع|warehouse)\s+/,"").replace(/\s+/g," ")
export function match<T>(rows:T[],query:string|undefined,label:(v:T)=>string[],missing:string){
 const q=clean(query||"")
 requireDetail(q,missing)
 const exact=rows.filter(x=>label(x).some(v=>clean(v)===q))
 const hits=exact.length?exact:rows.filter(x=>label(x).some(v=>clean(v).includes(q)))
 requireDetail(hits.length===1,missing+(hits.length?" "+hits.slice(0,5).map(v=>label(v).filter(Boolean).join(" · ")).join(" / "):""))
 return hits[0]!
}
export function range(a:Intent,defaultPeriod:Intent["period"]="all"){
 const day=today(),week=shift(day,-new Date(day+"T12:00Z").getUTCDay())
 if(a.from||a.to){
 const from=a.from||"0001-01-01",to=a.to||a.from!
 requireDetail(from<=to,"راجع بداية ونهاية الفترة.")
 return {from,to}
 }
 switch(a.period||defaultPeriod){
 case "today":return {from:day,to:day}
 case "yesterday":return {from:shift(day,-1),to:shift(day,-1)}
 case "tomorrow":return {from:shift(day,1),to:shift(day,1)}
 case "week":return {from:week,to:shift(week,6)}
 case "lastWeek":return {from:shift(week,-7),to:shift(week,-1)}
 case "nextWeek":return {from:shift(week,7),to:shift(week,13)}
 case "year":return {from:day.slice(0,4)+"-01-01",to:day}
 case "month":return {from:month(),to:end()}
 case "lastMonth":return {from:shift(month(),0,-1),to:shift(month(),-1)}
 case "nextMonth":return {from:shift(month(),0,1),to:end(shift(month(),0,1))}
 default:return {from:"0001-01-01",to:"9999-12-31"}
 }
}
export function context(b:Book,l:Ledger,selected:string,a:Intent,english:boolean){
 const tr=(ar:string,en:string)=>english?en:ar
 const money=(v:number|null)=>v===null?tr("التكلفة ناقصة","missing cost"):format(v)+tr(" د.أ"," JOD")
 const stores=active(b.warehouses)
 const w=a.warehouse==="*"?"":a.warehouse?match(stores,a.warehouse,x=>[x.name],tr("أي مستودع قصدك؟","Which warehouse?")).id:selected
 requireDetail(!w||by(stores,w),tr("اختار مستودع متاح.","Choose an active warehouse."))
 const party=a.contact?match(active(b.contacts),a.contact,c=>[c.name,c.company],tr("أي جهة قصدك بالضبط؟","Which contact?")):undefined
 const product=(name?:string)=>match(active(b.products).filter(scope(w)),name,p=>[p.name,p.sku],tr("شو اسم الصنف أو رمزه؟","Which product or SKU?"))
 const p=a.product?product(a.product):undefined
 const {from,to}=range(a,["overview","profit","summary","cashFlow","expenses","comparison","performance","statement"].includes(a.tool)?"month":"all")
 const within=(d:string)=>d>=from&&d<=to
 const fits=(e:Entry)=>{
 const d=l.debts.get(e.id)
 return scope(w)(e)&&(!party||party.id===e.contact)&&(!p||e.lines.some(x=>x.product===p.id))&&
 (!a.category||normalize(e.category)===normalize(a.category))&&(!a.reference||[e.ref,e.external].some(x=>normalize(x)===normalize(a.reference!)))&&
 (!a.side||customer(e)===(a.side==="customer"))&&
 (!a.status||!!d&&(a.status==="paid"?!d.left:a.status==="partial"?d.left>0&&d.paid>0:a.status==="overdue"?dues(d).some(x=>x.date&&x.date<today()):d.left>0))
 }
 const links:Reference[]=[]
 function link(page:Reference["page"],id:string,label:string,warehouse=w){
 if(links.length<12&&!links.some(x=>x.id===id&&x.page===page))links.push({page,id,label,w:warehouse})
 }
 if(party)link("contact",party.id,party.name)
 if(p)link("product",p.id,p.name,p.w)
 const ref=(e:Entry)=>link("detail",e.id,e.ref,e.w)
 const area=by(stores,w)?.name||tr("كل المستودعات","All warehouses")
 const period=from==="0001-01-01"?to==="9999-12-31"?"":tr("لغاية ","Until ")+to:from===to?from:from+" — "+to
 const answer=(lines:string[],dated=true,suggestion?:string):Part=>({text:[area+(party?" · "+party.name:""),dated?period:"",...lines].filter(Boolean).join("\n"),links,suggestion})
 return {b,l,a,w,english,party,p,product,tr,money,from,to,within,fits,link,ref,answer,stores}
}
export type Context=ReturnType<typeof context>
