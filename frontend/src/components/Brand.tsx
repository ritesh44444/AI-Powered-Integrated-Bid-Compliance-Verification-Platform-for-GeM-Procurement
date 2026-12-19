import type {ReactNode} from 'react'

export function Brand({workspace=false}:{workspace?:boolean}){
  return <span className="inline-flex items-baseline gap-2 whitespace-nowrap font-serif leading-none">
    <span className={workspace?'text-2xl font-bold sm:text-3xl':'text-lg font-bold'}>e-Anupalan</span>
    <span lang="hi" className={workspace?'text-base font-semibold text-muted sm:text-lg':'text-sm font-semibold text-muted'}>ई-अनुपालन</span>
  </span>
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
