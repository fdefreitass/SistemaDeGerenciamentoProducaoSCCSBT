import test from 'node:test'
import assert from 'node:assert/strict'
import { batchIssue, durationFits, paddingNeeded, audioGain, previewHoldMs, outputNameIssue, outputFilename } from '../src/lib/revoluxBatch.ts'
test('regressão: 66.07s original, corte 53s, vinheta 6.97s, total 60s',()=>{assert.equal(batchIssue([66.07],6.97,53,60),'');assert.ok(Math.abs(paddingNeeded(6.97,7)-0.03)<1e-8)})
test('vinheta curta além da tolerância continua bloqueada',()=>assert.match(batchIssue([66.07],6.8,53,60),/vinheta/))
test('original curto além da tolerância continua bloqueado',()=>assert.match(batchIssue([52.8],7,53,60),/vídeo 1/))
test('tolerância e fronteira inclusiva',()=>{assert.equal(durationFits(6.88,7),true);assert.equal(durationFits(6.879,7),false)})
test('lote sem mídias, sem vinheta, ou corte inválido',()=>{assert.ok(batchIssue([],7,53,60));assert.ok(batchIssue([66],null,53,60));assert.ok(batchIssue([66],7,60,60));assert.ok(batchIssue([66],7,NaN,60))})
test('não altera duração final quando vinheta longa',()=>{assert.equal(batchIssue([66],8,53,60),'');assert.equal(paddingNeeded(8,7),0)})
test('todos os arquivos do lote são validados',()=>assert.match(batchIssue([66,52],7,53,60),/vídeo 2/))

test('fade suave de saída e entrada mantém limites',()=>{assert.equal(audioGain(0,50,.5,'out'),1);assert.equal(audioGain(49.75,50,.5,'out'),.5);assert.equal(audioGain(50,50,.5,'out'),0);assert.equal(audioGain(0,10,.5,'in'),0);assert.equal(audioGain(.25,10,.5,'in'),.5);assert.equal(audioGain(1,10,.5,'in'),1);assert.equal(audioGain(0,10,0,'in'),1)})
test('duração mínima de gravação e proteção do último quadro',()=>{assert.ok(previewHoldMs(59000,60)>1000);assert.equal(previewHoldMs(61000,60),0)})
test('nomes de saída editáveis e extensão real',()=>{assert.equal(outputFilename('CH - SCC NEWS - 30s','webm'),'CH - SCC NEWS - 30s.webm');assert.equal(outputFilename('CH - SCC NEWS - 30s','mp4'),'CH - SCC NEWS - 30s.mp4');for(const n of ['', 'CON', 'LPT1.txt', 'a/b', 'a:b', 'teste.'])assert.ok(outputNameIssue(n));assert.equal(outputNameIssue('ASSINATURA - 01'), '')})
