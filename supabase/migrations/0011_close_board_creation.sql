-- ボードの新規作成を閉じる。
-- 匿名認証は誰でもサインインできるため、create_board が authenticated に開いていると、
-- アプリのURLを知った第三者が自分のボードを作ってメンバーになれる。メンバーになると
-- /api/og(Instagramへの中継と従量課金のClaude呼び出し)と写真のアップロードまで使える。
-- 夫婦のボードはすでにあるので、今後メンバーになれるのは招待URL(join_board)を
-- 知っている人だけにする。
--
-- 関数自体は残す。ボードを作り直す必要が出たら、SupabaseのSQLエディタ(postgresロール)
-- から boards / members に直接insertする(create_board は auth.uid() を使うので
-- SQLエディタからは呼べない)。

revoke execute on function public.create_board(name text) from authenticated;
