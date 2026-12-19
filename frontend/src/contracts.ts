export type Key = "GSTN"|"PAN_MCA21"|"UDYAM"|"EPFO"|"ESIC"|"DIGILOCKER"|"DEBARMENT"|"LOCAL_CONTENT"|"OEM"
export type Evidence = {document_id:string,page:number,evidence_snippet:string,confidence:number,extraction_method:"text"|"ocr"|"manual"}
export type Fact = Evidence & {field_name:string,value:string|number}
export type Rule = {id:Key,label:string,weight:number,critical:boolean,applicable:boolean,comparator:string,expected_value:string|number,source_page:number|null,source_snippet:string}
export type Check = {rule:Rule,status:"PASS"|"FAIL"|"UNKNOWN"|"MISSING"|"NOT_APPLICABLE",reason:string,recommendation:string,evidence:Fact[],registry:null|{source:Key,simulated:true,request_id:string,checked_at:string,status:"FOUND"|"NOT_FOUND"|"UNAVAILABLE",verified_fields:Record<string,string>,explanation:string}}
export type Evaluation = {id:string,bidder_id:string,rules_version:number,score:number|null,coverage:number|null,risk:"LOW"|"MEDIUM"|"HIGH"|null,provisional:boolean,checks:Check[]}
