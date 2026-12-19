# e-Anupalan • MVP contract v1

All routes below use /api. JSON unless specified. IDs are strings. Errors use detail (string or FastAPI validation array). A bearer token is required except on health, login and registration routes. Only fictional DEMO- identifiers. All registry calls are simulated.

| Method and path | Input | Success |
|---|---|---|
| GET /health | — | {status:"ok"} |
| GET /workspace | — | {events: ordered, authenticated audit events with subject IDs and snapshots} |
| GET /auth/registration | — | {mode:"disabled" or "local" or "code"} |
| POST /auth/register | {username,password,registration_code?} | {access_token,token_type:"bearer",username} |
| POST /auth/login | {username,password} | {access_token,token_type:"bearer",username} |
| POST /auth/logout | {} | {ok:true} |
| POST /tenders | {title,evaluation_date:"YYYY-MM-DD"} | {id,reference} |
| POST /tenders/{id}/documents | multipart file (PDF) | {document_id,rules:Rule[],warnings:string[]} |
| PUT /tenders/{id}/rules | {rules:Rule[]} | {version:number} |
| POST /tenders/{id}/bidders | {company_name,replaces?:current bidder ID} | {id} |
| POST /bidders/{id}/documents | multipart file (one PDF per call) | {document_id,facts:Fact[],warnings:string[]} |
| POST /bidders/{id}/verify | — | Evaluation |
| GET /evaluations/{id} | — | Evaluation |
| POST /evaluations/{id}/decision | {outcome:"APPROVE" or "REJECT" or "CLARIFY",reason:nonblank string} | {id,officer,created_at} |
| GET /evaluations/{id}/audit | — | {events:[{sequence,actor,action,timestamp_utc,previous_hash,event_hash,payload}]} |
| GET /assistant | — | {ready:boolean,model:string} |
| POST /assistant | {question,history:[{role:"user" or "assistant",text}],view,tender_id,evaluation_id,check_id} | {answer:string,sources:[{kind,id,label,pages}]}. Read-only |
| POST /assistant/stream | same as /assistant | JSON lines while the answer is written: {status}, {text}, {restart:true} (discard the text so far), then {sources} or {error} |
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

- A owns app/main.py, storage, auth, app/services/compliance.py, scoring, audit and deployment. Persist snapshots. Reject verification until confirmation. Never accept a score or officer identity from JSON.
- B owns app/services/parser.py and rules.py, connectors and demo PDFs. Export parse_tender(pdf: bytes, document_id: str) and parse_bid(pdf: bytes, document_id: str) returning the upload response dictionaries. Member 1 now owns evaluate(company_name, evaluation_date, rules, facts) in compliance.py. Member 2 exports lookup(key, ref) in rules.py returning Check.registry with simulated=true. For FOUND, verified_fields must include company and status (active or inactive). Member 1 calls summarize(checks). Preserve every registry response for audit.
- C owns frontend. Keep evaluation IDs for comparison and sign-off. Render UNKNOWN separately from MISSING. Only the officer submits outcomes.

Use plan.md section 5 for scoring. Score and coverage are percentages. Absent evidence is MISSING. Unavailable registry or unreadable evidence is UNKNOWN. No applicable weight yields null metrics. A new verification always gets a new ID.

## Backend integration notes

Use field_name equal to the matching Key. Emit numeric percentages for LOCAL_CONTENT, ISO expiry for OEM and DEMO- references for registry evidence. COMPANY holds the declared company name. Mark unreadable pages with UNREADABLE and malformed values with INVALID. Every fact needs page and snippet evidence.

The officer can change weight (1–100), critical, applicable and the local threshold (0–100). Send the complete ordered rule list. A newer tender upload requires fresh confirmation. Reverification creates a new snapshot. One signed decision per snapshot. Save the returned evaluation ID for subsequent retrieval.

A missing parser returns HTTP 503 on uploads. A missing registry module yields UNKNOWN on supplied references. The API process can start independently for contract testing.


A tender reference is T- followed by the tender creation event sequence padded to six digits. Keep using the full id in routes. For revised bids, send the latest bidder ID as replaces, upload the complete new set to the returned ID and verify it. Duplicate file sets, stale replacements and signing superseded evaluations return 409. A failed attempt leaves the current evaluation unchanged.
