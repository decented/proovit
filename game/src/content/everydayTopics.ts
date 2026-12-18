export const everydayTopics = [
  { id: 'everyday.bill', nameKey: 'everyday.bill.name', iconId: 'note' },
  { id: 'everyday.discount', nameKey: 'everyday.discount.name', iconId: 'shop' },
  { id: 'everyday.proportion', nameKey: 'everyday.proportion.name', iconId: 'basket' },
  { id: 'everyday.rate', nameKey: 'everyday.rate.name', iconId: 'box' },
  { id: 'everyday.pay-hours', nameKey: 'everyday.pay-hours.name', iconId: 'book' },
  { id: 'everyday.payslip', nameKey: 'everyday.payslip.name', iconId: 'coin' },
] as const

export type EverydayTopic = (typeof everydayTopics)[number]['id']
