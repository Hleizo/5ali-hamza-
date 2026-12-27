import {createHash} from "node:crypto"
import {by,active,scope,uid,blank,blankLine,dec,fils,number,today,kinds,sum,type Doc,type Entry} from "../domain/model.js"
import {customer,totals,postEntry,validate} from "../domain/accounting.js"
import {createPrint,templates} from "../domain/print.js"
import {newTask} from "../domain/reminders.js"
import type {Part,Reference} from "../domain/chat.js"
import {match,requireDetail,range,type Context} from "./context.js"
import type {Command} from "../services/book.js"

export function propose(c:Context,key=uid()){
 const {b,l,w,party,a,product,tr,money,answer,ref,from,to,fits}=c
 const tool=a.tool
 const day=range(a,"today")
 const scheduled=["task","appointment","reminder","reschedule"].includes(tool)
 const doc=["invoice","quote","sheet","statement"].includes(tool)
 const draft=(part:Part,target:Reference,patch:Command["patch"],check:unknown,document?:Doc)=>{
 const signature=createHash("sha256").update(JSON.stringify([part.text,target,check])).digest("hex")
 return {part:{...part,draft:{key,state:"pending" as const,target,document}},patch,signature}
 }
 const needParty=tr("شو اسم العميل أو المورّد بالضبط؟","Which customer or supplier?")
 requireDetail(w||scheduled||tool==="statement",tr("لأي مستودع؟","Which warehouse?"))
 if(!doc)requireDetail(day.from===day.to,tr("حدّد يوم واحد.","Which day?"))
 if(scheduled){
 const old=tool==="reschedule"?match(b.tasks.filter(scope(w)).filter(t=>!t.done&&(!party||t.contact===party.id)),a.search||a.title,t=>[t.title],tr("أي مهمة بدك تغيّر موعدها؟","Which task should move?")):undefined
 const invoice=a.reference?match(l.events.filter(fits),a.reference,e=>[e.ref,e.external],tr("شو رقم الفاتورة؟","Which invoice?")):undefined
 requireDetail(a.from||a.period,tr("لأي يوم؟","On which day?"))
 requireDetail(a.title||old,tr("شو عنوان الموعد أو المهمة؟","What should I call it?"))
 requireDetail(!["appointment","reminder"].includes(tool)||a.time,tr("أي ساعة، صباحاً ولا مساءً؟","What time, AM or PM?"))
 const t={...(old||newTask()),id:old?.id||key,title:old?.title||a.title!,type:old?.type||(tool==="appointment"?"موعد":tool==="reminder"?"متابعة اتصال":"مهمة"),date:day.from,time:a.time||old?.time||"",priority:a.priority==="high"?"عالية":a.priority==="low"?"منخفضة":old?.priority||"عادية",w:old?.w||invoice?.w||w,contact:old?.contact||party?.id||invoice?.contact||"",invoice:old?.invoice||invoice?.id||""}
 if(invoice)ref(invoice)
 return draft(answer([old?tr("تغيير الموعد من ","Reschedule from ")+old.date+" "+old.time:"",t.title,t.type+" · "+t.date+" "+t.time+" · "+t.priority,invoice?.ref||""],false),{page:"task",id:t.id,w:t.w,label:t.title},{tasks:[t]},[t,old])
 }
 const items=(quote=false)=>{
 const list=a.items||[]
 requireDetail(list.length,tr("شو الأصناف والكميات وسعر الوحدة؟","Which products, quantities and unit prices?"))
 return list.map(i=>{
 const x=product(i.product)
 requireDetail(i.quantity&&dec(i.quantity).gt(0),tr("كم الكمية من ","Quantity for ")+x.name+"؟")
 const price=i.price||(quote||tool==="sale"?x.price:"")
 requireDetail(price&&dec(price).gt(0),tr("كم سعر الوحدة لـ ","Unit price for ")+x.name+"؟")
 return {...blankLine(),name:x.name,qty:i.quantity,unit:x.unit,product:x.id,price}
 })
 }
 if(doc){
 const kind=tool as "statement"|"invoice"|"sheet"|"quote"
 const lang=a.language==="en"
 const brand=a.brand?match(active(b.contacts),a.brand,x=>[x.name,x.company],tr("شعار أي شركة؟","Which brand?")):kind==="sheet"?party:undefined
 const invoices=l.events.filter(e=>e.kind==="sale"&&fits(e)&&e.date>=from&&e.date<=to)
 if(kind==="invoice")requireDetail((party||a.reference)&&invoices.length===1,tr("شو رقم فاتورة البيع؟ ","Which sales invoice? ")+invoices.slice(-5).map(e=>e.ref).join(" / "))
 const e=kind==="invoice"?invoices[0]:undefined
 const recipient=party||by(b.contacts,e?.contact||"")||brand
 requireDetail(recipient,needParty)
 if(e)ref(e)
 const x=kind==="sheet"?product(a.product||a.items?.[0]?.product):undefined
 const rows=kind==="quote"?items(true).map(i=>[i.name,i.qty,i.unit,i.price]):x?x.attrs.split("\n").filter(row=>row.trim()&&!/cost|margin|profit|تكلف|ربح|هامش|شراء/i.test(row)).map(row=>{const [k,...v]=row.split(":");return [k!,v.join(":"),x.unit]}):[]
 requireDetail(!x||rows.length,tr("ما في مواصفات مسجلة للصنف.","No recorded specifications."))
 const d:Doc={id:key,title:lang?({sheet:"Data sheet",invoice:"Invoice",statement:"Account statement",quote:"Quotation"})[kind]:templates[kind],kind,recipient:recipient.id,brand:brand?.id||"",logo:brand?.logo||"",image:"",language:lang?"English":"العربية",description:"",rows,sections:"",footer:b.profile.footer,notes:"",product:x?.name||"",w,entry:e?.id||"",from,to,version:1,created:today(),snapshot:""}
 const view=createPrint(b,l,d)
 const saved={...d,snapshot:JSON.stringify(view)}
 return draft(answer([d.title+" · "+recipient.name,d.language,d.product,...view.rows.slice(0,6).map(r=>r.join(" · ")),...(view.summary||[]).map(r=>r.join(" "))],kind==="statement"),{page:"preview",id:key,w,label:d.title},{docs:[saved]},saved,d)
 }
 const k=({receive:"in",pay:"out",expense:"expense",sale:"sale",purchase:"buy",transfer:"transfer",addStock:"stock"} as const)[tool as "receive"]
 requireDetail(k,tr("شو العملية المطلوبة؟","Which action?"))
 const e:Entry={...blank(k,w,number(b,k)),id:key,date:day.from,contact:party?.id||"",amount:fils(a.amount||"0"),due:a.due||"",notes:a.title||""}
 const lines=[kinds[e.kind]+" · "+e.date,e.notes]
 const payment=e.kind==="in"||e.kind==="out"
 const bill=e.kind==="sale"||e.kind==="buy"||e.kind==="expense"
 if(payment||bill&&e.kind!=="expense"||a.method==="credit")requireDetail(party,needParty)
 if(e.kind==="expense"){
 requireDetail(a.category,tr("شو تصنيف المصروف؟","Which expense category?"))
 e.category=a.category
 lines.push(e.category)
 }
 if(["sale","buy","stock"].includes(e.kind)){
 e.lines=items()
 requireDetail(e.kind!=="stock"||e.lines.length===1,tr("حدّد صنف واحد لإضافة المخزون.","One stock addition at a time."))
 e.tax=bill?b.profile.tax:""
 const total=totals(e)
 requireDetail(!a.amount||total.total===e.amount,tr("المجموع مع الضريبة مختلف. راجع أسعار البنود.","The total including tax differs. Check unit prices."))
 e.amount=total.total
 lines.push(...e.lines.map(i=>i.name+" · "+i.qty+" "+i.unit+" × "+money(fils(i.price))),tr("ضريبة ","Tax ")+money(total.tax))
 }
 requireDetail(e.amount>0,tr("قديش المبلغ بالدينار؟","Amount in JOD?"))
 lines.push(money(e.amount))
 if(payment){
 const debts=Array.from(l.debts.values()).filter(d=>d.e.contact===party!.id&&d.e.w===w&&customer(d.e)===(e.kind==="in")&&d.e.date<=e.date&&d.left&&(!a.reference||fits(d.e)))
 const left=sum(debts,d=>d.left)
 requireDetail(e.amount<=left,tr("المبلغ أكبر من المتبقي على الذمم المطابقة. المتبقي ","Exceeds matching outstanding amount ")+money(left))
 let rest=e.amount
 for(const d of debts){
 if(!rest)break
 const amount=Math.min(rest,d.left)
 e.alloc.push({id:d.e.id,amount})
 lines.push(d.e.ref+" · "+money(amount));ref(d.e);rest-=amount
 }
 lines.push(tr("الرصيد قبل الدفعة ","Before ")+money(left),tr("بعد الدفعة ","Remaining ")+money(left-e.amount))
 }
 if(e.kind!=="stock"){
 requireDetail(a.method||a.account,tr("كاش ولا تحويل؟ حدّد الحساب.","Cash or bank? Which account?"))
 if(a.method==="credit"){
 requireDetail(bill,tr("حدّد حساب الدفع.","Which payment account?"))
 lines.push(tr("آجل","On credit"),e.due)
 }else{
 const accounts=active(b.accounts).filter(x=>(x.w===w||!x.w)&&(!a.method||x.bank===(a.method==="bank")))
 const q=tr("حدّد اسم الصندوق أو الحساب.","Which cashbox or bank account?")
 const account=a.account?match(accounts,a.account,x=>[x.name],q):accounts.length===1?accounts[0]:undefined
 requireDetail(account,q)
 e.account=account.id;e.method=account.bank?"تحويل":"نقدي"
 if(bill)e.initial=e.amount
 lines.push(e.method+" · "+account.name)
 if(e.kind==="transfer"){
 const dest=match(active(b.accounts),a.destination,x=>[x.name],tr("لأي حساب التحويل؟","Which destination account?"))
 e.dest=dest.id
 lines.push(tr("إلى ","To ")+dest.name+" · "+(by(b.warehouses,dest.w)?.name||""))
 }
 if(["transfer","expense","out","buy"].includes(e.kind))requireDetail((l.cash.get(e.account)||0)>=e.amount,tr("الرصيد المتاح بالحساب ما بكفي.","Insufficient available funds."))
 }
 }
 const test=structuredClone(b)
 postEntry(test,e)
 validate(test)
 return draft(answer(lines,false),{page:"detail",id:e.id,label:kinds[e.kind],w},{entries:test.entries.slice(b.entries.length),profile:test.profile},{...e,ref:""})
}
