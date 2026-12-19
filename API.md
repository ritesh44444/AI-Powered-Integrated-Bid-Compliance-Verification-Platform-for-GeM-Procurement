# BidVerify AI • MVP contract v1

All routes below use /api. JSON unless specified. IDs are strings. Errors use detail (string or FastAPI validation array). Bearer token required except login and health. Only fictional DEMO- identifiers. All registry calls are simulated.

| Method and path | Input | Success |
|---|---|---|
| GET /health | — | {status:"ok"} |
| POST /auth/login | {username,password} | {access_token,token_type:"bearer"} |
| POST /tenders | {title,evaluation_date:"YYYY-MM-DD"} | {id} |
| POST /tenders/{id}/documents | multipart file (PDF) | {document_id,rules:Rule[],warnings:string[]} |
| PUT /tenders/{id}/rules | {rules:Rule[]} | {version:number} |
| POST /tenders/{id}/bidders | {company_name} | {id} |
| POST /bidders/{id}/documents | multipart file (one PDF per call) | {document_id,facts:Fact[],warnings:string[]} |
| POST /bidders/{id}/verify | — | Evaluation |
| GET /evaluations/{id} | — | Evaluation |
| POST /evaluations/{id}/decision | {outcome:"APPROVE" or "REJECT" or "CLARIFY",reason:nonblank string} | {id,officer,created_at} |
| GET /evaluations/{id}/audit | — | {events:[{sequence,actor,action,timestamp_utc,previous_hash,event_hash,payload}]} |
| GET /audit/verify | — | {valid:boolean,count:number} |

Types below use TypeScript notation. Dates are ISO strings. Page numbers start at 1. Confidence is heuristic from 0 to 1.

~~~ts
type Key = "GSTN"|"PAN_MCA21"|"UDYAM"|"EPFO"|"ESIC"|"DIGILOCKER"|"LOCAL_CONTENT"|"OEM"
type Evidence = {document_id:string,page:number,evidence_snippet:string,confidence:number,extraction_method:"text"|"ocr"|"manual"}
type Fact = Evidence & {field_name:string,value:string|number}
type Rule = {id:Key,label:string,weight:number,critical:boolean,applicable:boolean,comparator:string,expected_value:string|number,source_page:number|null,source_snippet:string}
type Check = {rule:Rule,status:"PASS"|"FAIL"|"UNKNOWN"|"MISSING"|"NOT_APPLICABLE",reason:string,recommendation:string,evidence:Fact[],registry:null|{source:Key,simulated:true,request_id:string,checked_at:string,status:"FOUND"|"NOT_FOUND"|"UNAVAILABLE",verified_fields:Record<string,string>,explanation:string}}
type Evaluation = {id:string,bidder_id:string,rules_version:number,score:number|null,coverage:number|null,risk:"LOW"|"MEDIUM"|"HIGH"|null,provisional:boolean,checks:Check[]}
~~~

## Integration boundaries

- A owns app/main.py, storage, auth, scoring, audit and deployment. Persist snapshots. Reject verification until confirmation. Never accept a score or officer identity from JSON.
- B owns app/services/parser.py and rules.py, connectors and demo PDFs. Export parse_tender(pdf: bytes, document_id: str) and parse_bid(pdf: bytes, document_id: str) returning the upload response dictionaries. Export evaluate(company_name, evaluation_date, rules, facts) returning a list of Check dictionaries. A calls summarize(checks). Preserve every registry response for audit.
- C owns frontend. Keep evaluation IDs for comparison and sign-off. Render UNKNOWN separately from MISSING. Only the officer submits outcomes.

Use plan.md section 5 for scoring. Score and coverage are percentages. Absent evidence is MISSING. Unavailable registry or unreadable evidence is UNKNOWN. No applicable weight yields null metrics. A new verification always gets a new ID.
