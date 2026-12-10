-- DON の Rarity「DON(金枠)」「DON(特殊)」を「DON(パラレル)」にまとめる(261210)。Supabase の SQL Editor で実行する。
-- 先に件数を確認する(11件のはず)
select rarity, count(*) from public.cards where rarity in ('DON(金枠)', 'DON(特殊)') group by rarity;

update public.cards
   set rarity = 'DON(パラレル)', updated_at = now()
 where rarity in ('DON(金枠)', 'DON(特殊)');
