import { useCallback, useEffect, useState } from 'react'
import type { BudgetTree, TreeChapter } from '../../lib/bc3'
import { supabase } from '../../lib/supabase'
import type { Budget, BudgetChapter, BudgetItem, ClientBudgetChapter } from '../../lib/types'

export interface ChapterNode extends BudgetChapter { chapters: ChapterNode[]; items: BudgetItem[] }

export function useBudgets(projectId: string | undefined) {
  const [budgets, setBudgets] = useState<Budget[] | null>(null)
  const reload = useCallback(async () => {
    if (!projectId) return
    const { data } = await supabase.from('budgets').select('*').eq('project_id', projectId).is('deleted_at', null).order('version', { ascending: false })
    setBudgets((data as Budget[]) ?? [])
  }, [projectId])
  useEffect(() => { void reload() }, [reload])
  return { budgets, reload }
}

/** Capítulos y partidas de una versión, ya en árbol. */
export function useBudgetTree(budgetId: string | null) {
  const [tree, setTree] = useState<ChapterNode[] | null>(null)
  const reload = useCallback(async () => {
    if (!budgetId) { setTree([]); return }
    const [c, i] = await Promise.all([
      supabase.from('budget_chapters').select('*').eq('budget_id', budgetId).order('sort'),
      supabase.from('budget_items').select('*').eq('budget_id', budgetId).order('sort'),
    ])
    const chapters = (c.data as BudgetChapter[]) ?? []
    const items = (i.data as BudgetItem[]) ?? []
    const build = (parent: string | null): ChapterNode[] => chapters
      .filter((x) => (x.parent_id ?? null) === parent)
      .sort((a, b) => a.sort - b.sort)
      .map((x) => ({ ...x, chapters: build(x.id), items: items.filter((it) => it.chapter_id === x.id).sort((a, b) => a.sort - b.sort) }))
    setTree(build(null))
  }, [budgetId])
  useEffect(() => { void reload() }, [reload])
  return { tree, reload }
}

export function nodesToTree(nodes: ChapterNode[]): BudgetTree {
  const conv = (n: ChapterNode): TreeChapter => ({
    code: n.code, title: n.title, chapters: n.chapters.map(conv),
    items: n.items.map((i) => ({ code: i.code, unit: i.unit, short_description: i.short_description, long_description: i.long_description, quantity: Number(i.quantity), unit_price: Number(i.unit_price) })),
  })
  return nodes.map(conv)
}

export function useClientBudget(projectId: string | undefined) {
  const [rows, setRows] = useState<ClientBudgetChapter[] | null>(null)
  useEffect(() => {
    if (!projectId) return
    void supabase.rpc('client_budget_summary', { p_project: projectId }).then(({ data }) => setRows((data as ClientBudgetChapter[]) ?? []))
  }, [projectId])
  return rows
}
