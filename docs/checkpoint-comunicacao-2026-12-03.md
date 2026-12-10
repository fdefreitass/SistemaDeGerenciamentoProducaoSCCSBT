# Checkpoint — Central de Comunicação (03/12/2026)

Solicitação: pausar os e-mails automáticos até nova autorização. A integração Gmail e o histórico permanecem preservados.

## Estado confirmado no Supabase
- `private.email_config_scc.ativo = false`.
- Job `scc-email-fila` desativado, programação preservada (`*/5 * * * *`).
- Histórico: 106 aceitos pelo Gmail, 30 falhas, 1 ignorado, nenhum pendente ou processando no momento da verificação.
- As 30 falhas estavam registradas como prazo de envio ou tentativas esgotados.
- Nenhum disparo de recuperação autorizado. Não reativar automaticamente.

## Retomada
1. Auditar a causa das falhas, limites e validade das credenciais OAuth; rotacionar a chave do worker anteriormente exposta em captura de tela.
2. Conferir regras e modelos da Central de Comunicação, mantendo notificações internas independentes do canal externo.
3. Testar envio isolado e verificar o recebimento. Não reenviar automaticamente notificações antigas ou de resultado incerto.
4. Somente após autorização explícita, reativar o controle global e o job de processamento, verificando ambos no banco.

A pausa não remove credenciais, modelos, regras por evento ou registros históricos. Nenhum código de aplicação foi alterado nesta etapa. O endpoint de teste manual não foi removido.
