import {active,by,dec,end,fils,kinds,month,scope,shift,sum,today,type Entry} from "../domain/model.js"
import {customer,dues,isInvoice,report,zero} from "../domain/accounting.js"
import {normalize} from "../domain/query.js"
import {agenda,late} from "../domain/reminders.js"
import {requireDetail,type Context} from "./context.js"

export function read(c:Context){
 const {b,l,a,w,party,p,tr,money,from,to,within,fits,link,ref,answer,stores}=c
 const tool=a.tool,empty=tr("ما لقيت سجلات مطابقة.","No matching records.")
 const dateFilter=!!(a.from||a.to||a.period)
 const limited=(rows:string[])=>rows.length?[...rows.slice(0,12),rows.length>12?tr("عرضت أول 12 من ","Showing first 12 of ")+rows.length:""]:[empty]
 const find=(s:string)=>!a.search||normalize(s).includes(normalize(a.search))
 const name=(e:Entry)=>by(b.contacts,e.contact)?.name||e.category||e.ref
 const filtered=l.events.filter(fits)
 const events=filtered.filter(e=>within(e.date))
 const show=(e:Entry)=>{
 ref(e)
 const debt=l.debts.get(e.id)
 return [e.date,e.ref,kinds[e.kind],name(e),money(e.amount),debt?tr("باقي ","Left ")+money(debt.left):""].filter(Boolean).join(" · ")
 }
 const cash=report(b,l,w,from,to)
 const ar=tr("إلك","Receivables"),ap=tr("عليك","Payables"),actual=tr("المتاح حالياً","Available now")
 const profit=tr("صافي الربح","Net profit"),sales=tr("صافي المبيعات","Revenue"),expenses=tr("المصاريف","Expenses")
 const fig=(s:string,n:number|null)=>s+"  "+money(n)
 const expenseTip=tr("وين راحت مصاري هالشهر؟","Break down this month's expenses")
 const next=tr("شو لازم أدفع الأسبوع الجاي؟","What's due next week?")
 const rows=[...l.debts.values()].filter(d=>d.left&&fits(d.e))
 switch(tool){
 case "help":return answer([tr("بقدر أراجع دفترَك، أرتب مواعيدك أو أجهّز مسودة تراجعها قبل الحفظ. شو حاب نعمل؟","I can review your books, plan your day or prepare a draft for approval. What would you like to do?")],false,expenseTip)
 case "clarify":{
 const fields={warehouse:"أي مستودع قصدك؟",contact:"لمين بالضبط؟",product:"شو اسم الصنف والكمية؟",time:"أي ساعة بالضبط، صباحاً ولا مساءً؟",amount:"قديش المبلغ بالدينار؟",method:"كاش، تحويل ولا آجل؟",date:"بأي تاريخ؟",request:"ممكن توضح طلبك شوي؟"}
 return answer([tr(fields[a.missing||"request"],"Could you clarify the "+(a.missing||"request")+"?")],false)
 }
 case "warehouses":case "performance":{
 const list=stores.filter(s=>!w||s.id===w).map(s=>({s,r:report(b,l,s.id,from,to)})).sort((x,y)=>(y.r.profit??-Infinity)-(x.r.profit??-Infinity))
 return answer(limited(list.map(({s,r})=>{link("warehouse",s.id,s.name,s.id);return [s.name,s.activity,...(tool==="performance"?[fig(profit,r.profit),fig(sales,r.sales)]:[])].join(" · ")})),tool==="performance")
 }
 case "cash":{
 const accounts=active(b.accounts).filter(scope(w)).filter(x=>!a.account||normalize(x.name)===normalize(a.account))
 requireDetail(!a.account||accounts.length===1,tr("أي حساب قصدك؟","Which account?"))
 return answer([fig(actual,a.account?l.cash.get(accounts[0]!.id)||0:cash.current),...accounts.slice(0,12).map(x=>fig(x.name,l.cash.get(x.id)||0))],false,next)
 }
 case "projection":{
 const incoming=a.side==="customer"
 const obligations=rows.filter(d=>customer(d.e)===incoming)
 const left=sum(obligations,d=>d.left)
 const amount=a.amount?fils(a.amount):sum(obligations,d=>sum(dues(d).filter(i=>!dateFilter||!!i.date&&within(i.date)),i=>i.amount))
 requireDetail(!party||amount<=left,tr("المبلغ أكبر من الرصيد المتبقي ","Amount exceeds balance ")+money(left))
 obligations.slice(0,10).forEach(d=>ref(d.e))
 return answer([tr("توقّع فقط، بافتراض ","Projection only, assuming ")+(incoming?tr("تحصيل ","collection of "):tr("دفع ","payment of "))+money(amount)+tr(" وبدون أي حركة ثانية."," with no other cash flows."),fig(actual,cash.current),fig(tr("المتوقع","Projected cash"),cash.current+(incoming?amount:-amount)),...(!a.amount||party?[fig(tr("المتبقي من الذمم","Debt left"),left-amount)]:[]),dateFilter&&!a.amount?tr("بحسب تواريخ الاستحقاق المسجلة فقط.","Only dated dues in this period."): ""],dateFilter,next)
 }
 case "receivables":case "payables":case "overdue":{
 const group=new Map<string,number>(),details:string[]=[]
 for(const d of rows){
 if(tool!=="overdue"&&customer(d.e)!==(tool==="receivables"))continue
 const due=dues(d).filter(i=>(!dateFilter||!!i.date&&within(i.date))&&(tool!=="overdue"||i.date&&i.date<today()))
 if(!due.length)continue
 const amount=sum(due,i=>i.amount),id=d.e.contact||d.e.id
 const key=(customer(d.e)?ar:ap)+" · "+name(d.e)
 group.set(id,(group.get(id)||0)+amount)
 details.push(key+" · "+d.e.ref+" · "+(due[0]!.date||tr("بدون موعد","Undated"))+" · "+money(amount))
 ref(d.e)
 }
 const ranked=Array.from(group,([id,amount])=>({id,amount})).sort((x,y)=>y.amount-x.amount)
 const names=ranked.map(({id,amount})=>{const x=by(b.contacts,id);if(x)link("contact",x.id,x.name);return fig(x?.name||by(b.entries,id)?.category||"",amount)})
 return answer([tool==="overdue"?tr("الدفعات المتأخرة","Overdue payments"):fig(tool==="receivables"?ar:ap,sum(ranked,x=>x.amount)),...limited(tool==="overdue"||party||dateFilter?details:a.focus==="top"?names.slice(0,1):names)],dateFilter,next)
 }
 case "company":{
 const company=party||b.profile
 return answer([company.name,company.company,company.phone,company.terms].filter(Boolean),false)
 }
 case "documents":case "search":{
 requireDetail(tool!=="search"||a.search||party||p||a.reference,tr("عن شو أبحث؟","What should I search for?"))
 const found:string[]=[]
 for(const d of b.docs.filter(scope(w)))if(within(d.created)&&(!party||d.recipient===party.id)&&(!p||d.product===p.name)&&(!a.reference||d.entry&&fits(by(b.entries,d.entry)!))&&find(d.title+" "+d.product)){
 link("preview",d.id,d.title,d.w);found.push(d.title+" · "+d.created)
 }
 for(const f of b.files)if((!w||f.w===w)&&!party&&!p&&!a.reference&&!dateFilter&&find(f.name)){link("files",f.id,f.name);found.push(f.name)}
 if(tool==="search"){
 for(const e of events)if(find([e.ref,e.external,name(e),e.category,e.notes,...e.lines.map(x=>x.name)].join(" ")))found.push(show(e))
 if(!a.reference&&!dateFilter){
 for(const x of active(b.contacts))if((!party||party.id===x.id)&&find(x.name+" "+x.company)){link("contact",x.id,x.name);found.push(x.name)}
 for(const x of active(b.products).filter(scope(w)))if((!p||p.id===x.id)&&find(x.name+" "+x.sku)){link("product",x.id,x.name,x.w);found.push(x.name)}
 }
 }
 return answer(limited(found))
 }
 case "appointments":case "reminders":case "tasks":case "priorities":{
 const list=agenda(b,l,w).filter(t=>within(t.date)&&(!party||t.contact===party.id)&&(!a.reference||l.events.some(e=>e.id===t.invoice&&fits(e)))&&find(t.title)&&
 (a.status==="done"?t.done:a.status==="overdue"?late(t):!t.done)&&
 (tool==="appointments"?t.type==="موعد":tool==="tasks"?t.type!=="موعد":true))
 const score=(t:typeof list[number])=>(late(t)?4:0)+(t.priority==="عالية"?2:t.priority==="منخفضة"?0:1)
 if(tool==="priorities")list.sort((x,y)=>score(y)-score(x))
 return answer(limited(list.map(t=>{
 if(t.id.startsWith("due-"))link("detail",t.invoice,t.title,t.w);else link("task",t.id,t.title,t.w)
 return [late(t)?tr("متأخر","Late"):"",t.date,t.time,t.title,t.priority].filter(Boolean).join(" · ")
 })),true,tr("رتبلي شغلي لبكرا حسب الأولوية","Prioritize tomorrow"))
 }
 case "inventory":case "lowStock":case "movements":{
 if(tool==="movements")return answer(limited(l.movements.filter(m=>within(m.e.date)&&(!w||by(b.products,m.id)?.w===w)&&(!p||p.id===m.id)&&(!party||party.id===m.e.contact)).reverse().map(m=>{ref(m.e);return [m.e.date,m.e.ref,by(b.products,m.id)?.name,m.qty,money(m.amount)].join(" · ")})))
 const list=active(b.products).filter(scope(w)).filter(x=>(!p||p.id===x.id)&&find(x.name+" "+x.sku)).map(x=>({x,s:l.stock.get(x.id)||zero()})).filter(({x,s})=>tool==="inventory"||s.qty.lte(dec(x.low)))
 return answer([fig(tr("قيمة المخزون الحالية","Current inventory value"),sum(list,i=>i.s.worth)),...limited(list.map(({x,s})=>{link("product",x.id,x.name,x.w);return [x.name,s.qty.toFixed()+" "+x.unit,money(s.worth)].join(" · ")}))],false)
 }
 case "transactions":case "invoices":case "sales":case "purchases":case "customerStatement":case "supplierStatement":{
 const statement=tool.endsWith("Statement")
 requireDetail(!statement||party,tr("لمين كشف الحساب؟","Which contact?"))
 const list=events.filter(e=>tool==="transactions"||tool==="invoices"&&isInvoice(e)||tool==="sales"&&["sale","returnSale"].includes(e.kind)||tool==="purchases"&&["buy","returnBuy"].includes(e.kind)||statement&&(tool==="customerStatement"?["ar","sale","in","returnSale"]:["ap","buy","expense","out","returnBuy"]).includes(e.kind))
 const total=sum(list,e=>e.amount*(e.kind.startsWith("return")?-1:1))
 return answer([statement?fig(tr("الرصيد المستحق حالياً","Currently outstanding"),sum(rows.filter(d=>customer(d.e)===(tool==="customerStatement")),d=>d.left)):tool==="sales"||tool==="purchases"?fig(tr("إجمالي الفواتير بعد المرتجعات","Invoices net of returns"),total):"",...limited(list.reverse().map(show))])
 }
 case "overview":case "cashFlow":case "summary":case "profit":case "expenses":case "comparison":{
 const set=new Set(filtered)
 const scoped={...l,events:filtered,journal:l.journal.filter(j=>set.has(j.e)),missing:l.missing.filter(e=>set.has(e))}
 const r=report(b,scoped,w,from,to)
 const lines:string[]=[]
 if(tool==="comparison"||tool==="expenses"){
 const full=from===month(from)&&to===end(from)
 requireDetail(from!=="0001-01-01",tr("شو الفترة اللي بدك تقارنها؟","Which period should I compare?"))
 const start=full?shift(from,0,-1):shift(from,-1-(Date.parse(to)-Date.parse(from))/86400000),stop=shift(from,-1)
 const prev=report(b,scoped,w,start,stop)
 lines.push(fig(expenses,r.expenses),tr("مقابل ","Compared to ")+start+" — "+stop+" · "+money(prev.expenses),fig(tr("الفرق","Difference"),r.expenses-prev.expenses))
 if(tool==="comparison")lines.push(fig(sales,r.sales)+" / "+money(prev.sales),fig(profit,r.profit)+" / "+money(prev.profit))
 const cats=new Map<string,number>()
 for(const x of r.categories)cats.set(x.name,x.amount)
 for(const x of prev.categories)cats.set(x.name,(cats.get(x.name)||0)-x.amount)
 for(const [key,diff] of [...cats].sort((x,y)=>y[1]-x[1]).slice(0,12)){
 lines.push(fig(key,r.categories.find(x=>x.name===key)?.amount||0)+" · "+(diff>0?tr("زادت ","up "):diff<0?tr("قلّت ","down "):tr("ثابتة ","unchanged "))+money(Math.abs(diff)))
 }
 filtered.filter(e=>e.kind==="expense"&&e.date>=start&&e.date<=to).reverse().slice(0,10).forEach(ref)
 }else{
 if(tool!=="profit"&&tool!=="cashFlow")lines.push(fig(actual,cash.current),fig(ar,sum(rows.filter(d=>customer(d.e)),d=>d.left)),fig(ap,sum(rows.filter(d=>!customer(d.e)),d=>d.left)))
 if(tool!=="cashFlow")lines.push(fig(sales,r.sales),fig(tr("المشتريات","Purchases"),r.purchases),fig(tr("تكلفة المبيعات","Cost of goods sold"),r.missing.length?null:r.cost),fig(expenses,r.expenses),fig(profit,r.profit))
 if(tool!=="profit")lines.push(fig(tr("داخل","Inflows"),r.incoming),fig(tr("خارج","Outflows"),r.outgoing),fig(tr("صافي التدفق","Net cash flow"),r.net))
 r.entries.slice(-10).reverse().forEach(ref)
 }
 return answer(lines,true,tool==="expenses"?next:expenseTip)
 }
 }
}
