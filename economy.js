import { cars, carIds, categories } from './cars.js?v=11'

const format = new Intl.NumberFormat('en-US')
export const cr = (value) => format.format(value) + ' CR'
export const fresh = () => ({
  owned: [],
  build: Object.fromEntries(categories.map((k) => [k, 0])),
})

function credits(value) {
  // Some exported wallets contain the grouped display value.
  if (typeof value === 'string') {
    const amount = value.trim().replace(/\s*CR$/i, '')
    if (!/^(?:\d+|\d{1,3}(?:[, \u00a0\u202f]\d{3})+)$/.test(amount)) return 0
    value = Number(amount.replace(/[,\s]/g, ''))
  }
  return Number.isSafeInteger(value) && value >= 0 ? value : 0
}

function restore(id, record) {
  const entry = fresh()
  const owned = new Set(
    Array.isArray(record?.owned)
      ? record.owned.filter((x) => typeof x === 'string')
      : [],
  )
  for (const key of categories) {
    const index = record?.build?.[key]
    if (Number.isInteger(index) && cars[id].catalog[key][index]) {
      entry.build[key] = index
      // Older saves didn't always record a fitted upgrade in the inventory.
      if (index) owned.add(key + index)
    }
  }
  entry.owned = [...owned]
  return entry
}

export function decodeSave(record) {
  const save = {
    credits: credits(record?.credits),
    car: 'm4',
    garage: [],
    cars: {},
  }
  for (const id of carIds) {
    if (
      id === 'm4' ||
      record?.cars?.[id] ||
      (Array.isArray(record?.garage) && record.garage.includes(id))
    ) {
      save.garage.push(id)
      save.cars[id] = restore(
        id,
        record?.cars?.[id] ?? (id === 'm4' ? record : null),
      )
    }
  }
  if (save.garage.includes(record?.car)) save.car = record.car
  if (tracked(save, record?.target)) {
    const { id, category, index } = record.target
    save.target = { id, category, index }
  }
  return save
}

// One transaction per button press. A preview on a locked car never becomes
// a paid part of the vehicle order. All amounts stay in integer credits.
export function quote(save, id, category, index) {
  const car = cars[id],
    entry = save.cars[id]
  const [name, price] = car.catalog[category][index]
  const vehicle = !entry
  const fitted = entry?.build[category] === index
  const owned =
    !vehicle && (fitted || !price || entry.owned.includes(category + index))
  const cost = vehicle ? car.price : owned ? 0 : price
  const after = save.credits - cost
  return {
    vehicle,
    fitted,
    owned,
    name: vehicle ? car.name : name,
    price,
    cost,
    after,
    shortfall: Math.max(0, -after),
    enabled: !fitted && after >= 0,
  }
}

// Pins are catalog coordinates only. Prices and progress always come from
// the current order, never from a second saved balance or a cached price.
export function tracked(save, pin = save.target) {
  if (!pin || !carIds.includes(pin.id)) return null
  const { id, category, index } = pin
  if (
    !categories.includes(category) ||
    !Number.isInteger(index) ||
    !cars[id].catalog[category][index]
  )
    return null
  const q = quote(save, id, category, index)
  if (!q.cost || q.vehicle !== (index === 0)) return null
  return {
    ...q,
    id,
    category,
    index,
    title: q.vehicle ? q.name : cars[id].badge + ' · ' + q.name,
  }
}
