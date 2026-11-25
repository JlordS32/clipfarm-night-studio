// Clips in the order their moments appear in the recording; clips whose moment is unknown go last.
export function orderByMoment<Item>(items: Item[], momentAt: (item: Item) => number | undefined) {
  return items
    .map((item, index) => ({ item, index, at: momentAt(item) }))
    .toSorted((left, right) => (left.at ?? Infinity) - (right.at ?? Infinity) || left.index - right.index)
    .map(({ item }) => item)
}
