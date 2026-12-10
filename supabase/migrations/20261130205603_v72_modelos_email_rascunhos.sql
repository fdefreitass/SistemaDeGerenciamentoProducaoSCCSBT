create table public.scc_modelos_email (
 evento text primary key check (evento in ('solicitacao_decidida','material_atribuido','vigencia_proxima','vigencia_vencida')),
 assunto text not null check (char_length(btrim(assunto)) between 3 and 180 and assunto !~ '[\r\n]'),
 mensagem text not null check (char_length(btrim(mensagem)) between 3 and 4000),
 botao text not null check (char_length(btrim(botao)) between 3 and 80 and botao !~ '[\r\n]'),
 revisao integer not null default 1 check (revisao >= 1),
 atualizado_em timestamptz not null default now()
);
alter table public.scc_modelos_email enable row level security;
revoke all on public.scc_modelos_email from public, anon, authenticated;
grant select on public.scc_modelos_email to authenticated;
grant update (assunto,mensagem,botao,revisao,atualizado_em) on public.scc_modelos_email to authenticated;
create policy scc_modelos_ler on public.scc_modelos_email for select to authenticated using ((select private.papel_atual()) = 'admin');
create policy scc_modelos_editar on public.scc_modelos_email for update to authenticated using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
insert into public.scc_modelos_email (evento,assunto,mensagem,botao) values
 ('solicitacao_decidida','Atualização de uma solicitação','Você recebeu uma atualização operacional no SCC Produção. Acesse sua conta para conferir os detalhes e as ações disponíveis.','Acessar SCC Produção'),
 ('material_atribuido','Novo material atribuído a você','Você recebeu uma atualização operacional no SCC Produção. Acesse sua conta para conferir os detalhes e as ações disponíveis.','Acessar SCC Produção'),
 ('vigencia_proxima','Material próximo do vencimento','Você recebeu uma atualização operacional no SCC Produção. Acesse sua conta para conferir os detalhes e as ações disponíveis.','Acessar SCC Produção'),
 ('vigencia_vencida','Material com vigência vencida','Você recebeu uma atualização operacional no SCC Produção. Acesse sua conta para conferir os detalhes e as ações disponíveis.','Acessar SCC Produção');

create table public.scc_modelos_email_testes (
 janela bigint primary key,
 evento text not null references public.scc_modelos_email(evento),
 administrador uuid not null,
 criado_em timestamptz not null default now()
);
alter table public.scc_modelos_email_testes enable row level security;
revoke all on public.scc_modelos_email_testes from public, anon, authenticated;
grant select, insert on public.scc_modelos_email_testes to service_role;
;