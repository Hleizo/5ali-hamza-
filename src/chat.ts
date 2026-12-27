import type {Doc} from "./model";
export type Reference={page:"contact"|"detail"|"product"|"preview"|"task"|"warehouse"|"files";id:string; label:string;w?:string}
export type Proposal={key:string;state:"pending"|"confirm"|"cancel";target:Reference;document?:Doc}
export type Part={text:string;links:Reference[];suggestion?:string;draft?:Proposal}
export type Answer={parts:Part[]}
export type Turn={thread:string;id:string;question:string;response:Answer}
export type Thread={thread:string;title:string;created:string}
export type Fallback={local:"offline"|"quota"|"private"|"unconfigured"}
