import type {ReactNode} from 'react'

export function Brand(){
  return <span className="font-serif text-lg font-bold whitespace-nowrap">e-Anupalan <span lang="hi" className="text-sm font-semibold text-muted">ई-अनुपालन</span></span>
}

/** Bilingual page header used on every screen. */
export function PageHeader({hi,en,note,children}:{hi:string,en:string,note?:ReactNode,children?:ReactNode}){
  return <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink pb-2">
    <div className="min-w-0">
      <h1 className="text-2xl"><span lang="hi">{hi}</span> <span className="text-muted font-normal">/</span> {en}</h1>
      {note&&<p className="mt-0.5 text-[13px] text-muted">{note}</p>}
    </div>
    {children&&<div className="flex flex-wrap items-end gap-2">{children}</div>}
  </div>
}
