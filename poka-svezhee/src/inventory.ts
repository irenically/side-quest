import { supabase } from './supabase'
import type { Category } from './category'

export type Place = 'fridge' | 'freezer' | 'medicine'
export type DateKind = 'label' | 'estimate'
export type Item = { id: string; name: string; barcode?: string; quantity: string; category: Category; place: Place; date: string; dateKind: DateKind; addedAt: string }

type InventoryRow = { id: string; owner_id: string | null; crew_id: string; name: string; barcode: string | null; quantity: string; category: Category; place: Place; date: string | null; date_kind: DateKind; added_at: string }
const toItem = (row: InventoryRow): Item => ({ id: row.id, name: row.name, barcode: row.barcode || undefined, quantity: row.quantity, category: row.category || 'other', place: row.place, date: row.date || '', dateKind: row.date_kind, addedAt: row.added_at })
const toRow = (item: Item, ownerId: string, crewId: string) => ({ id: item.id, owner_id: ownerId, crew_id: crewId, name: item.name, barcode: item.barcode || null, quantity: item.quantity, category: item.category || 'other', place: item.place, date: item.date || null, date_kind: item.dateKind, added_at: item.addedAt })

export async function loadCloudInventory(ownerId: string, crewId: string) {
  const itemQuery = supabase.from('inventory_items').select('*')
  const [itemsResult, knownResult] = await Promise.all([
    itemQuery.eq('crew_id', crewId),
    supabase.from('saved_barcodes').select('barcode,name').eq('owner_id', ownerId),
  ])
  if (itemsResult.error) throw itemsResult.error
  if (knownResult.error) throw knownResult.error
  return {
    items: (itemsResult.data as InventoryRow[]).map(toItem),
    known: Object.fromEntries(knownResult.data.map(row => [row.barcode, row.name])) as Record<string, string>,
  }
}

export async function saveCloudItem(ownerId: string, crewId: string, item: Item, editing: boolean) {
  const row = toRow(item, ownerId, crewId)
  const { error } = editing
    ? await supabase.from('inventory_items').update({ name: row.name, barcode: row.barcode, quantity: row.quantity, category: row.category, place: row.place, date: row.date, date_kind: row.date_kind }).eq('id', item.id)
    : await supabase.from('inventory_items').insert(row)
  if (error) throw error
  if (item.barcode) {
    const { error: knownError } = await supabase.from('saved_barcodes').upsert({ owner_id: ownerId, barcode: item.barcode, name: item.name }, { onConflict: 'owner_id,barcode' })
    if (knownError) throw knownError
  }
}

export async function deleteCloudItem(itemId: string) {
  const { error } = await supabase.from('inventory_items').delete().eq('id', itemId)
  if (error) throw error
}
