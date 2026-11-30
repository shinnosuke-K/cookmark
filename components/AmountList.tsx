interface AmountListProps {
  items: { name: string; amount?: string | null }[];
}

/**
 * 食材・調味料を「名前 ... 分量」の行で並べる読み取り専用のリスト。
 * 作るときに見るのは分量なので、右側の分量は薄くせず本文と同じ濃さで出す。
 */
export function AmountList({ items }: AmountListProps) {
  return (
    <ul className="ck-list">
      {items.map((item, index) => (
        <li key={index}>
          <div className="ck-row">
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            {item.amount && <span className="flex-none">{item.amount}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
