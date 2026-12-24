# CLAUDE.md — Cookmark

## プロジェクト概要

**Cookmark** は、夫婦2人でInstagramのレシピ投稿を共有・管理するPWA。
InstagramのDMでレシピを送り合うと「どれを作ったか/まだか」が管理できない、という課題を解決する。

コア体験のループ:

1. インスタでレシピ投稿を見つける → リンクをコピー → Cookmarkを開いて貼り付けバナーから追加(未挑戦リストに積まれる)
2. 作ったらカードの「作った!」を1タップ → ボトムシートで「リピート確定 / イマイチ」の2択を即答(写真・メモは任意)
3. 「リピート確定」フィルタが、時間とともに夫婦の定番レシピ集になる

### プロダクト原則(実装判断に迷ったらここに戻る)

- **登録の摩擦を最小に**。追加とステータス変更は最短タップ数を最優先する
- **入力ゼロでも探せる**。自動で付く情報(ステータス・追加者・日付)だけで絞り込みが成立すること。カテゴリは固定の選択肢からの任意入力のみ
- **静かな道具**。通知なし。リアルタイム同期なし。開いたときに最新であればよい
- **Instagram連携はベストエフォート**。自動取得が失敗しても手動入力で常に成立する二段構え
- **完全無料で運用**。有料サービス・独自ドメインは使わない。Claude APIだけは例外で、Claude Maxプランに毎月付与されるAPIクレジットの範囲で使う(Consoleの自動リロードは無効のままにし、付与分を使い切ったら自動取得が正規表現の結果へ戻るだけにする)

## ユーザーとスコープ

- 利用者は夫婦2人のみ。ストア公開・一般公開はしない
- ボードは1つを2人で共有。アカウント登録は不要(匿名認証+招待トークン)
- 通知機能は実装しない(意図的な仕様)

## 技術スタック

| 領域 | 選定 | 備考 |
|---|---|---|
| フレームワーク | Next.js (App Router) | 実質SPAとして構築。ほぼ全てクライアントコンポーネント |
| ホスティング | Vercel 無料枠 | `cookmark-seven.vercel.app`(mainへのpushで自動デプロイ) |
| DB / 認証 / ストレージ | Supabase 無料枠 | PostgreSQL + 匿名認証 + Storage |
| データ取得 | TanStack Query + @supabase/supabase-js | クライアントから直接Supabaseを叩く。認可はRLSが担保 |
| UI | Tailwind CSS v4 | 最新のiOS(iOS 26)標準に寄せたデザイン(システムカラー・システムフォント・グループ化リスト + Phosphor Icons)。シート・プッシュ画面・トースト・確認ダイアログは自作の軽量コンポーネント |
| PWA | Serwist (@serwist/next) | next-pwaは使わない(メンテ停滞のため)。オフラインキャッシュは頑張らない |
| 画像圧縮 | browser-image-compression | アップロード前に長辺1200px / quality 0.8 に圧縮 |
| レシピ情報の構造化 | Claude API (@anthropic-ai/sdk) | `claude-haiku-5-5`。`/api/og` の中からのみ呼ぶ。認証は本番がWorkload Identity Federation(Vercelが発行するOIDCトークンを `@vercel/oidc` で取得し、Anthropicの短命トークンに交換)、ローカル開発が `.env.local` の `ANTHROPIC_API_KEY` |

APIルート(Route Handler)は原則不要。例外はInstagram取得プロキシ `/api/og` と画像プロキシ `/api/og/image`(実装済み。ベストエフォート機能で、同一オリジン以外からの呼び出しは403)。どちらもボードのメンバー限定で、リクエストのアクセストークンでメンバーと確認できなければ401を返す(`app/api/og/board-member.ts`)。同一オリジン検査はヘッダーの偽装で通るため、Instagramへの中継と従量課金のClaude呼び出しを第三者に使わせないための本当のゲートはこちら。VercelにはClaudeのAPIキーを置かない。本番は `ANTHROPIC_FEDERATION_RULE_ID` / `ANTHROPIC_ORGANIZATION_ID`(と任意で `ANTHROPIC_SERVICE_ACCOUNT_ID` / `ANTHROPIC_WORKSPACE_ID`)をProduction環境にだけ設定し、Anthropic側のフェデレーションルールで「このプロジェクトのproduction環境」のトークンだけを受け付ける(プレビューデプロイからは交換できない)。依存パッケージは `package-lock.json` をコミットして固定する(サーバーがAPIキーを持つため、ビルドごとに未確認の新しい版を取り込まない)。

## データモデル

```sql
-- ボード(夫婦で1つ)
create table boards (
  id uuid primary key default gen_random_uuid(),
  invite_token text unique not null,
  created_at timestamptz not null default now()
);

-- メンバー(匿名認証ユーザーとボードの紐付け)
create table members (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references boards(id),
  anon_user_id uuid not null,        -- auth.uid()
  display_name text not null,        -- 「夫」「妻」など自由入力
  created_at timestamptz not null default now(),
  unique (board_id, anon_user_id)
);

-- レシピ
create table recipes (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references boards(id),
  instagram_url text,
  post_shortcode text,               -- /p/xxx または /reel/xxx のxxx部分
  title text not null,
  author_handle text,
  status text not null default 'todo',  -- 'todo' | 'cooked'
  verdict text,                          -- 'repeat' | 'meh' | null
  category text,                         -- '主菜'|'副菜'|'汁物'|'麺・丼'|'おやつ'|null
  memo text,
  photo_path text,                       -- Supabase Storageのパス
  added_by uuid not null,                -- members.id
  cooked_at timestamptz,
  created_at timestamptz not null default now(),
  cook_count integer not null default 0, -- 作った回数(「また作った!」で加算)
  ingredients text,                      -- 食材名のカンマ区切り(検索・「よく使う」候補の集計元)
  ingredient_amounts jsonb,              -- 食材ごとの分量の配列 [{name, amount}](調味料と同じ形)。自動取得で得た分量の表示専用
  seasonings jsonb,                      -- 調味料と分量の配列 [{name, amount}]。自動取得の表示専用
  instructions jsonb                     -- 作り方の手順の配列(作る順)。自動取得の表示専用
);
```

実スキーマの正は `supabase/migrations/`(番号順に適用)。

設計上の意図:

- `status` と `verdict` は**分離する**。「作ったが未評価」(ボトムシートを閉じた場合)を許容するため
- 評価は2択のみ(星評価にしない)。夫婦で意見が割れにくく即答できることを優先
- ステータスは共有で1つ。「どちらが作ったか」は区別しない(仕様として確定済み)
- 評価はあとから詳細画面で変更できる(未評価に戻すことも可)。「また作った!」で `cook_count` を加算する

## 認可(Row Level Security)

- 全テーブルでRLSを有効化
- `recipes` / `members`: `auth.uid()` が同じ `board_id` の `members` に存在する行のみ select / insert / update / delete 可
- ボード参加は **security definer のRPC関数 `join_board(token text, name text)`** に閉じ込める:
  - invite_tokenが一致するボードを検索し、呼び出し元の `auth.uid()` を members にinsertする
  - invite_tokenをRLSポリシーに直接使わない(参加処理を関数に閉じることで漏れを防ぐ)
- ボードの新規作成は閉じてある。RPC `create_board(name text)` は残っているが authenticated からも EXECUTE を剥奪済みで、アプリに作成の導線は無い(匿名認証は誰でもサインインできるので、開けておくと第三者が自分のボードを作ってメンバーになり、`/api/og` と写真のアップロードを使えてしまう)。メンバーになれるのは招待URLを知っている人だけ。招待なしで開いた人には「招待URLから参加してください」の案内だけを出す
- 招待URLの再発行はRPC `rotate_invite_token()`(呼び出し元の所属ボードのトークンを差し替える)
- `join_board` と `rotate_invite_token` は PUBLIC / anon から EXECUTE を剥奪し authenticated のみに許可する。例外は `is_board_member` で、RLSポリシー評価に使われるため anon にも実行を許可している(未サインインには false を返すだけ)

## 画面構成

```
app/
  layout.tsx            # manifest / Providers
  page.tsx              # 未挑戦リスト(ホーム)+ 貼り付けて追加ボタン + 追加シート
  archive/page.tsx      # アーカイブ(リピート確定フィルタ・カテゴリ・検索)
  tonight/page.tsx      # 今夜どうする(ランダム提案)
  join/[token]/page.tsx # 招待URL → JoinScreen → ホームへ
  recipe/[id]/page.tsx  # 詳細(embed遅延ロード、編集・評価変更・また作った!・削除)
  settings/page.tsx     # 表示名、招待URLの表示・コピー・再発行
  api/og/               # Instagram取得プロキシ(route.ts / image/route.ts / same-origin.ts / board-member.ts)
lib/
  supabase.ts           # クライアント生成 + 匿名サインイン
  board.ts / recipes.ts / photos.ts  # TanStack Queryフックとミューテーション
  instagram.ts          # URL解析(shortcode抽出)+ OGデータ取得
  instagram-embed.ts    # embedページのHTML解析(サーバー側)
  recipe-structurer.ts  # キャプションから料理名・カテゴリ・食材をClaudeで抽出(サーバー側)
  prompts/              # Claudeに渡すプロンプト本文(.txt)。next.config.tsのwebpackルールで文字列としてimportする
  categories.ts / verdict.ts / database.types.ts
components/
  ios.tsx                                            # iOS標準の部品(ValueRow / SwitchRow / PushScreen / OptionPicker)
  RecipeCard / ArchiveRecipeCard / RecipeThumbnail   # リスト行とサムネイル
  AddRecipeForm / PasteBanner                        # 追加フロー
  CookedSheet / Sheet / ConfirmDialog / Toast        # シート・ダイアログ・トースト(自作)
  TabBar / JoinScreen / IngredientInput / AmountList / InstagramEmbed
  Glass / liquid-glass/                              # 浮かせる部品のガラスの地(liquid-glass/ は外部からのコピー)
```

### 各画面の要点

- **ホーム(未挑戦リスト)**: 画面下部(タブバーの上)に「貼り付けて追加」の主ボタンを固定。タイトルの下に「カテゴリ」「まとめ方」の行があり、選択中の値だけを見せてプッシュ遷移で選ぶ。行には サムネイル / タイトル / 補足1行(カテゴリ・投稿者・追加者)/ 「作った!」ボタン。追加フォームはボトムシートで、URLがあれば自動取得が走る(直前に追加したのと同じURLは再事前入力しない)。URLのshortcodeがボード内の既存レシピと一致したら「追加済み」の注意と詳細へのリンクを出す(追加自体は止めない)
- **作った!フロー**: タップ → 自作のボトムシートで「リピート確定 / イマイチ」の2択(シート下端に固定した大きなボタン2つ)+ 任意の写真・メモ欄(メモは1行)。2択のどちらかを押せば即クローズして保存し、アーカイブ画面へ遷移する。シートを閉じた場合は `status='cooked', verdict=null` で保存(ホームに留まる)。どちらの場合も保存後のトーストに「元に戻す」を付け、未挑戦へ戻せる。シートのメモは既存メモ(自動取得したキャプション等)を消さず、その前に追記する
- **アーカイブ**: デフォルトは全件(新しい順)。「リピート確定のみ」のスイッチを一番上に。カテゴリは選択中の値だけを見せる行からプッシュ遷移で選ぶ。フリーワード検索(title / 食材 / memo 対象)。行の右端に評価を文字で表示(リピート確定には回数 ×N を添える)
- **今夜どうする**: 未挑戦リストからランダム1件を1行で表示、下固定の「別のにする」で引き直し(直前と同じものは出さない。候補1件のみなら「他の候補がありません」トースト)。「リピート確定から選ぶ」スイッチで引く元を切り替える
- **詳細画面**: この画面を見ながら調理するので、材料・調味料・作り方をプッシュ遷移なしで縦1列に並べる(クラシルのレシピページに倣った構成。「材料」「作り方」の見出しを立て、材料は名前を左・太字の分量を右に置いた区切り線つきの行、調味料は同じリストの中の「調味料」の区切り行でまとめ、作り方は丸い番号つきの行。調理中に離れて読めることを優先し、この画面だけは「見出しを置かない」「スクロールなしの1画面」の例外とする)。上端のバーは「戻る(丸いアイコンボタン)/ タイトル / 編集」。タイトル・カテゴリ・評価・食材・メモの編集、Instagramの投稿、「未挑戦に戻す」(2回以上作っていれば確認ダイアログ)、削除(確認ダイアログ)は「編集」でプッシュ遷移した画面にまとめ、その右上の「保存」で保存する。Instagram embed iframeは編集画面の「Instagramの投稿」を開いたときに初めてロードする(iframe内で投稿全体をスクロール可)。写真があれば一番上に横長(3:2)で表示する(無ければ何も出さない)。主ボタンは下に固定し、未挑戦なら「作った!」(同じボトムシート)、作った後は「また作った!(N回目)」。タブバーは出さない。「戻る」は来た画面へ戻る(履歴が無ければホーム)

## Instagram連携の実装方針(重要な制約)

**Meta公式のoEmbed APIは使わない**(アプリ審査が必要で個人利用に見合わない)。

- **表示**: 詳細画面でのみ `https://www.instagram.com/p/{shortcode}/embed/captioned/` をiframeで遅延ロード。リスト画面ではiframeを使わない(重いため)。リストのサムネイルは、ユーザーがアップした写真があればそれを表示、なければプレースホルダー
- **URL解析**: 貼り付けテキストから `instagram\.com\/(p|reel|reels)\/([\w-]+)` でshortcodeを抽出。クエリパラメータや共有用の余分な文字列は除去
- **自動取得**: 追加時に `/api/og`(embed/captionedページのサーバー側解析)でタイトル・投稿者・キャプション・画像をベストエフォートで取得する。続けてキャプションをClaudeに渡し、料理名・カテゴリ・食材と分量・調味料と分量・作り方を構造化する(応答では食材も調味料も同じ `{name, amount}` の配列で返し、分量の記載が無ければ amount は空文字)(出力はJSONスキーマで固定し、ツールは持たせない)。追加シートでは食材を手入力させず、自動取得した食材は「食材」の行に名前だけ出し、プッシュ遷移先で分量つきの読み取り専用の一覧を見せる(食材の手入力・削除は詳細画面の編集で行う)。食材の編集は詳細の「編集」→「食材」のページで行い、1行1項目のリストで左に削除ボタンと名前、右に分量を出す(分量は手入力・編集できず、食材を消すとその分量も消える)。調味料と分量は食材とは別に保存し(検索や「よく使う」候補に混ぜないため)、詳細画面に読み取り専用で表示する。作り方は手順の文字列の配列で保存し(順番は配列の並びで表し、番号は持たせない)、詳細画面に番号付きリストとして読み取り専用で表示する(キャプションに作り方が無ければ空配列が返り、保存しない)。タイトル/投稿者/カテゴリは未入力の間だけ事前入力し、キャプションはメモへ、画像は圧縮してサムネイルとして自動添付する。URL欄への手入力・貼り付けでも600msデバウンスで取得が走る
- **フォールバック**: 解析失敗・自動取得失敗・embed表示失敗はエラーにせず、タイトル手入力のフォームに自然に流す。Claudeでの構造化が認証の失敗を含めて失敗・タイムアウト(8秒)した場合は、正規表現で得た結果(キャプション1行目をタイトルにする)をそのまま返す。**自動取得はベストエフォート、手動が常に効く**
- タイトルは追加時に必須(自動取得は補助。プレースホルダーで「例: 鶏むね肉のねぎ塩レモン」のように促す)

## クリップボード検知の実装方針

- `navigator.clipboard.readText()` は**ユーザー操作起点でしか呼べない**。iOS Safariでは毎回ネイティブのペースト許可UIが出る
- 「開いた瞬間に自動検知」は実装しない。ホームの「+ 貼り付けて追加」ボタンのタップハンドラ内で readText を呼ぶ
- readTextが拒否・失敗した場合は通常のURL入力フォームを表示

## PWA要件

- manifest: `name: "Cookmark"`, `short_name: "Cookmark"`, standalone表示
- service workerは最小構成(インストール可能性のためのみ)。オフライン対応は不要(Instagram閲覧にオンライン必須のため)
- **iOS対策(必須)**: iOSのPWAはSafariのサイトデータ削除で匿名認証セッションが消える。設定画面に**招待URL(再参加リンク)を常時表示**し、セッション消失時に同じボードへ再参加できる導線を必ず残す
- Android向け: manifestに `share_target` を定義し、Instagramの共有シートから直接追加できるようにする(iOSは非対応だが害はない)

## 無料枠の運用上の注意

- Supabase無料枠は1週間非アクティブでプロジェクトが一時停止する。`.github/workflows/keepalive.yml` が1日2回、3テーブルへSELECTを送って停止を防ぐ(週2回・1本ずつでは防げなかった)
- 写真は必ずクライアント側で圧縮してからStorageへアップロード(無料枠1GBの節約)
- Vercel無料枠は非商用利用のみ(私用アプリなので問題なし)

## 実装状況

初期実装(土台〜PWA化)は完了し、本番稼働中(Vercel + Supabase、夫婦で実利用)。UIはその後 Broadsheet デザインを経て、iOS標準に寄せたデザインへ作り直した。機能追加時は feature ブランチ → レビュー → main へマージ → push(スキーマ変更は `supabase db push` も)の流れで進める。

CI は GitHub Actions のワークフロー定義そのものを検査する(actionlint / ghalint / zizmor と、`gh actions-lock --verify` による lockfile 検証)。Action のバージョンは `.github/workflows/actions.lock` で固定しているため、ワークフローの `uses:` を追加・変更したら `gh actions-lock` を実行して lockfile を更新し、一緒にコミットする(lockfile は手で編集しない)。

## コーディング規約・方針

- TypeScript strict。DBの型は `lib/database.types.ts` に手書きで維持する(スキーマ変更時に一緒に更新)
- コンポーネントは `"use client"` を基本とし、サーバーコンポーネントは layout 等の骨組みのみ
- データ取得はTanStack Queryに統一。`refetchOnWindowFocus: true` で「開いたら最新」を実現(Realtimeは使わない)。キャッシュは `PersistQueryClientProvider` でlocalStorageに24時間保存し、PWAを開き直したときは前回の一覧を即座に描いてから裏で取り直す(写真の署名付きURLは失効するため保存対象外)
- モバイルファーストでスタイリング(想定利用はほぼスマホ)。最小フォントサイズ14px、タップターゲット44px以上
- ビジュアルはiOS標準に従う: 独自の配色・書体・カード・ラジオボタンは持たず、システムカラー(ライト/ダークは既定で端末の設定に従う「システム」。設定画面の「外観」で システム / ライト / ダーク を端末ごとに選べる。ライトかダークを選んだときだけ localStorage に保存して `<html data-theme>` に反映し、「システム」に戻すと保存を消す: `lib/theme.ts` / `lib/theme-init.ts`)、システムフォント、グループ化リスト、標準のボタンとスイッチで組む。形と配置は最新のiOS(iOS 26)に合わせる: 浮いたカプセル形のタブバー、丸いバーボタン(戻る・閉じるはアイコンだけ、保存など確定操作だけ塗り)、カプセル形のボタン、大きな角丸(26px)で行の高さ52pxのリスト、画面の端から離して浮かせるシート、カプセル形ボタンのアラート。浮かせる部品(タブバー・検索欄・丸いボタン・バーボタン・主ボタン)の地は Liquid Glass で描く。部品は `components/Glass.tsx`(`data-glass-host=""` を付けた要素の最初の子に置く。主ボタンなど塗りのものは `tinted`)を使い、描画エンジン `components/liquid-glass/` は外部(MIT)からそのままコピーしたものなので手を入れない(ESLintの対象外)。WebGL2 が使えない端末では、半透明の無地 + ぼかしの CSS の見た目がそのまま残るようにする。検索は画面上部に欄を置かず、ホームとアーカイブでタブバーの右に丸い検索ボタンを並べる。押すとタブバーが検索欄と閉じるボタンに入れ替わる(`components/TabBar.tsx`、キーワードの共有とキーボード分の持ち上げは `lib/search.tsx`)。セクション見出しは置かず、最低限の情報で、できるだけスクロールなしの1画面に収める(詳細画面の材料・作り方だけは例外)。選択肢は選択中の値だけを1行で見せ、プッシュ遷移先で選ぶ(`components/ios.tsx` の `ValueRow` + `OptionPicker`)。ON/OFFはスイッチ(`SwitchRow`)。主ボタンは画面下に固定し、数があればボタンに入れる(例:「また作った!(2回目)」)。デザイントークンと部品のクラス(`ck-*`)は `app/globals.css`。旧Broadsheetのデザイン資料 `docs/design_handoff_cookmark_ui/` は gitignore対象(コミットしない)
- UIテキストは日本語。トーンは簡潔・フレンドリー(「作った!」「今夜どうする?」)
- エラーは握りつぶさずトースト表示。ただしInstagram embed失敗だけは静かにフォールバック

## やらないこと(明示的な非スコープ)

- プッシュ通知・リマインダー
- Meta公式API連携・Instagramログイン
- 夫婦それぞれの「作った」個別管理(共有ステータス1つで確定)
- 自由入力タグ・星評価
- 3人以上のボード共有UI(データモデル上は可能だが、UIは2人前提でよい)
- 独自ドメイン、課金機能、多言語対応

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
