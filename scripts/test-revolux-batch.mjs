import test from 'node:test'
import assert from 'node:assert/strict'
import { batchIssue, durationFits, paddingNeeded, audioLevels, parseSeconds, safeOutputName, checkExport, assessPreview } from '../src/lib/revoluxBatch.ts'
test('regressão: 66.07s original, corte 53s, vinheta 6.97s, total 60s',()=>{assert.equal(batchIssue([66.07],6.97,53,60),'');assert.ok(Math.abs(paddingNeeded(6.97,7)-0.03)<1e-8)})
test('vinheta curta além da tolerância continua bloqueada',()=>assert.match(batchIssue([66.07],6.8,53,60),/vinheta/))
test('original curto além da tolerância continua bloqueado',()=>assert.match(batchIssue([52.8],7,53,60),/vídeo 1/))
test('tolerância e fronteira inclusiva',()=>{assert.equal(durationFits(6.88,7),true);assert.equal(durationFits(6.879,7),false)})
test('lote sem mídias, sem vinheta, ou corte inválido',()=>{assert.ok(batchIssue([],7,53,60));assert.ok(batchIssue([66],null,53,60));assert.ok(batchIssue([66],7,60,60));assert.ok(batchIssue([66],7,NaN,60))})
test('não altera duração final quando vinheta longa',()=>{assert.equal(batchIssue([66],8,53,60),'');assert.equal(paddingNeeded(8,7),0)})
test('todos os arquivos do lote são validados',()=>assert.match(batchIssue([66,52],7,53,60),/vídeo 2/))

test('suave: atenua original antes e assinatura após o corte',()=>{const o={transition:'soft',fade:1};assert.deepEqual(audioLevels(49.5,50,60,o),[0.5,0]);assert.deepEqual(audioLevels(50,50,60,o),[0,0]);assert.deepEqual(audioLevels(50.5,50,60,o),[0,0.5])})
test('crossfade: mistura durante a janela após o corte',()=>assert.deepEqual(audioLevels(50.5,50,60,{transition:'crossfade',fade:1}),[0.5,0.5]))
test('corte seco e fade limitado',()=>{assert.deepEqual(audioLevels(50,50,60,{transition:'none',fade:1}),[0,1]);assert.deepEqual(audioLevels(0.5,1,2,{transition:'soft',fade:3}),[0.5,0])})
test('tempos aceitam vírgula e ponto, rejeitam texto e vazio',()=>{assert.equal(parseSeconds('53,25'),53.25);assert.equal(parseSeconds('60'),60);assert.ok(Number.isNaN(parseSeconds('')));assert.ok(Number.isNaN(parseSeconds('abc')))})
test('nome para download preserva extensão e sanitiza caracteres',()=>{assert.equal(safeOutputName('CH - SCC NEWS - 60s.mp4','mp4'),'CH - SCC NEWS - 60s.mp4');assert.equal(safeOutputName('VT/01','webm'),'VT_01.webm')})
test('exportação rejeita 59s e resolução incorreta',()=>{assert.throws(()=>checkExport(59,1920,1080,60));assert.throws(()=>checkExport(60,1280,720,60));assert.throws(()=>checkExport(60.3,1920,1080,60));assert.doesNotThrow(()=>checkExport(60.07,1920,1080,60))})

test('prévia curta ou longa legível é preservada com aviso, sem aprovação',()=>{for(const d of [59,59.98,60.21,61]){const r=assessPreview(d,1920,1080,60);assert.equal(r.duration,d);assert.match(r.warning,/não validada/)}assert.equal(assessPreview(60.07,1920,1080,60).warning,null)})
test('duração não aferida nunca é inventada',()=>{const r=assessPreview(Infinity,1920,1080,60);assert.equal(r.duration,null);assert.match(r.warning,/não aferida/)})
test('divergências grandes ou resolução errada continuam bloqueadas',()=>{assert.throws(()=>assessPreview(58.9,1920,1080,60));assert.throws(()=>assessPreview(61.1,1920,1080,60));assert.throws(()=>assessPreview(60,1280,720,60))})
