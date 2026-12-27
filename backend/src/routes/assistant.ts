import {Router,type Request,type Response} from "express"
import {rateLimit} from "express-rate-limit"
import type {Database} from "../types/database.js"
import type {Provider} from "../assistant/cloudflare.js"
import {assistant,question,history,list,decision} from "../assistant/service.js"

export function assistantRoutes(database:(req:Request,res:Response)=>Database,provider?:Provider){
 const router=Router()
 router.get("/status",(_req,res)=>{res.json({enabled:!!provider?.enabled})})
 router.post("/threads",async(req,res)=>{res.json(await database(req,res).chat("list",list.parse(req.body)))})
 router.post("/history",async(req,res)=>{res.json(await assistant(database(req,res)).history(history.parse(req.body)))})
 router.post("/delete",async(req,res)=>{await database(req,res).chat("delete",history.pick({thread:true}).parse(req.body));res.sendStatus(204)})
 router.post("/decision",async(req,res)=>{res.json(await assistant(database(req,res)).decide(decision.parse(req.body)))})
 router.post("/ask",rateLimit({windowMs:60000,limit:10,keyGenerator:req=>req.ownerId!,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"طلبات كثيرة. حاول بعد دقيقة."}}),async(req,res)=>{
 const stop=new AbortController()
 res.once("close",()=>{if(!res.writableEnded)stop.abort()})
 const result=await assistant(database(req,res),provider).ask(question.parse(req.body),stop.signal)
 if(!res.destroyed)res.json(result)
 })
 return router
}
