import {z} from "zod"
import {ledger} from "../domain/accounting.js"
import {by,active,type Book} from "../domain/model.js"
import type {Answer,Turn,Fallback,Part} from "../domain/chat.js"
import {Problem,type Database} from "../types/database.js"
import {unpack,prepare,command} from "../services/book.js"
import {type Provider,type Intent,Exhausted,sensitive,intent} from "./cloudflare.js"
import {context,Clarify} from "./context.js"
import {read} from "./reads.js"
import {propose} from "./drafts.js"

type Stored=Answer & {english:boolean;scope:string;actions:Intent[];signatures:string[]}
type Row=Turn & {response:Stored}
export const question=z.strictObject({thread:z.uuid(),id:z.uuid(),question:z.string().trim().min(1).max(1500),scope:z.union([z.uuid(),z.literal("")])})
export const decision=z.strictObject({thread:z.uuid(),id:z.uuid(),index:z.int().min(0).max(5),key:z.uuid(),action:z.enum(["confirm","cancel"])})
export const list=z.strictObject({offset:z.int().nonnegative().max(1000000).default(0)})
export const history=list.extend({thread:z.uuid()})
const publicAnswer=(response:Stored):Answer=>({parts:response.parts})
export function interpret(book:Book,scope:string,english:boolean,actions:Intent[]):Stored{
 const l=ledger(book)
 const signatures=actions.map(()=>"")
 const parts=actions.map((a,i):Part=>{
 try{
 const c=context(book,l,scope,a,english)
 const facts=read(c)
 if(facts)return facts
 const d=propose(c)
 signatures[i]=d.signature
 return d.part
 }catch(err){
 const text=err instanceof Clarify?err.message:err instanceof Error&&/^[\u0600-\u06ff]/.test(err.message)?err.message:english?"Please check the requested details.":"راجع تفاصيل الطلب."
 return {text,links:[]}
 }
 })
 return {scope,english,actions,signatures,parts}
}
export function assistant(db:Database,provider?:Provider){
 const load=async()=>unpack(await db.read(-1)).book
 return {
 async history(input:z.infer<typeof history>):Promise<Turn[]>{
 const rows=await db.chat("read",input) as Row[]
 return rows.map(({id,thread,question,response})=>({id,thread,question,response:publicAnswer(response)}))
 },
 async ask(input:z.infer<typeof question>,signal:AbortSignal):Promise<Answer|Fallback>{
 if(!provider?.enabled)return {local:"unconfigured"}
 if(sensitive(input.question))return {local:"private"}
 const {id,thread,scope}=input
 const recent=await db.chat("read",{thread,limit:3}) as Row[]
 const memory=recent.filter(x=>x.response.scope===scope&&!sensitive(x.question)).map(x=>({question:x.question,actions:x.response.actions}))
 const request=provider.request(input.question,memory)
 const reservation=await db.chat("start",{...input,units:request.units}) as {quota?:boolean;cached?:Stored|null}
 if(reservation.quota)return {local:"quota"}
 if("cached" in reservation){
 if(!reservation.cached)throw new Problem(409,"طلبك لسه قيد المعالجة.")
 return publicAnswer(reservation.cached)
 }
 try{
 const book=await load()
 if(scope&&!by(active(book.warehouses),scope))throw new Problem(422,"راجع المستودع المحدد.")
 const {plan,tokens}=await request.run(signal)
 signal.throwIfAborted()
 const response=interpret(book,scope,plan.english,plan.actions)
 await db.chat("finish",{id,thread,response,tokens})
 return publicAnswer(response)
 }catch(err){
 await db.chat("abort",{id,thread}).catch(()=>{})
 if(err instanceof Problem)throw err
 return {local:err instanceof Exhausted?"quota":"offline"}
 }
 },
 async decide(input:z.infer<typeof decision>):Promise<Answer>{
 const {id,thread,index,key,action}=input
 const saved=await db.chat("get",{id,thread}) as Stored|null
 const draft=saved?.parts[index]?.draft
 const changed=()=>new Problem(409,"تغيّرت المسودة أو الأرصدة. اطلب معاينة جديدة قبل التأكيد.")
 if(!saved||!draft||draft.key!==key)throw changed()
 if(draft.state===action)return publicAnswer(saved)
 if(draft.state!=="pending")throw changed()
 const params:Record<string,unknown>={id,thread,index,key}
 if(action==="confirm"){
 const book=await load()
 const a=intent.parse(saved.actions[index])
 const fresh=propose(context(book,ledger(book),saved.scope,a,saved.english),key)
 if(fresh.signature!==saved.signatures[index])throw changed()
 const c=command.parse({rev:book.rev,key,action:"تأكيد مسودة · "+fresh.part.draft.target.label,patch:fresh.patch})
 params.rev=book.rev
 params.changes=prepare(book,c,new Map()).changes
 }
 return publicAnswer(await db.chat(action,params) as Stored)
 }
 }
}
