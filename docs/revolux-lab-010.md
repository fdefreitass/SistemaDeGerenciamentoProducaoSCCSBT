# Revolux LAB 010 — homologação isolada

Base: backup/v8-antes-arrastar-subsecoes-2026-12-03, commit 930607e44ef78d20ba58126c37d6ae4911ca8b3d. Não é a versão publicada confirmada; não mesclar em main nem em produção sem reconciliar. Feature flag VITE_REVOLUX_LAB=true em .env.local (não commitar). Acesso pelo menu Revolux · LAB ou /revolux, somente admin ativo após login ou demo local de desenvolvimento. Nenhuma migration, gravação de banco ou acesso Drive. Grade: consulta existente, RLS vigente. Grade Interna não consta nesta base.

## Teste local sem conexão corporativa

1. Clone o repositório, checkout homolog/revolux-lab-010. npm ci.
2. Crie .env.local com VITE_DATA_SOURCE=demo e VITE_REVOLUX_LAB=true. npm run dev. Abra URL indicada pelo Vite, /painel e menu Revolux.
3. Crie pedido de laboratório e baixe JSON. Use o pacote separado Revolux LAB 010 (Python). Inicie com workspace e media-root locais, importe na aba SCC · Homologação. Cadastre mídias autorizadas ou sintéticas. Gere proposta ou monte timeline manual com projeto rx-<request_id>. Salve uma versão de duração exata. Renderize retorno na aba SCC.
4. No SCC, reabra o pedido se necessário, importe retorno JSON e MP4. Assista e marque conferência. Teste rejeição de arquivo trocado, duração divergente, pedido diferente e importação duplicada.
5. Para testar leitura de Grade real, use configuração autorizada do SCC apenas em homologação. O modo demo não acessa a Grade real. Não use credenciais de produção para uma instância não confiável.

O protocolo por arquivo não autentica a estação nem é aprovação corporativa. O retorno é prévia 960x540, não máster. Não há fila compartilhada, conexão em tempo real, publicação, integração com Grade Interna, Central de Upload ou entrega automática. A flag é conveniência de interface, não fronteira de segurança para dados; as políticas RLS existentes permanecem. Arquivos podem conter briefing; armazenar somente em locais autorizados. Nenhum merge/deploy deve ser feito automaticamente.
