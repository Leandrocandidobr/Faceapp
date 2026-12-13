# FacePlan Pro — MVP (PWA)

App para clínicas de estética: análise facial 3D, simulação ilustrativa, pacientes, agenda, propostas e plano de assinatura.
Next.js 16 + Tailwind 4 + Three.js + MediaPipe Face Mesh. Roda 100% no navegador: fotos e fichas ficam no aparelho (IndexedDB).

## Rodar no computador

```bash
npm install
npm run dev        # http://localhost:3000
```

A câmera só funciona em `localhost` ou HTTPS.

## Publicar na Vercel

1. Suba esta pasta num repositório do GitHub.
2. Na Vercel: **Add New → Project → Import** o repositório. Ela detecta Next.js sozinha; não precisa mudar nada.
3. Deploy. A URL `https://seu-projeto.vercel.app` já é o PWA instalável.

Outra opção: `npm run build` gera a pasta `out/` (site estático) — dá para subir em Netlify, GitHub Pages ou qualquer hospedagem.

## Gerar APK (Android)

1. Publique primeiro (Vercel).
2. Acesse **pwabuilder.com**, cole a URL publicada e escolha **Android → Generate**.
3. Ele entrega o `.apk` (para instalar direto) e o `.aab` (para a Play Store), usando Trusted Web Activity.
4. Para tirar a barra de endereço no app, coloque o arquivo `assetlinks.json` que o PWABuilder gera em `public/.well-known/assetlinks.json` e publique de novo.

No iPhone: abrir a URL no Safari → Compartilhar → Adicionar à Tela de Início.

## Onde mexer

| O quê | Arquivo |
| --- | --- |
| Nome do produto | `src/lib/brand.ts` |
| Preços e limites dos planos | `src/lib/plans.ts` |
| Cores e tipografia | `src/app/globals.css` (bloco `@theme`) |
| Catálogo de procedimentos, dados demo | `src/lib/db.ts` |
| Regiões da simulação (pontos, intensidade) | `src/lib/faceModel.ts` |
| Visualizador 3D | `src/components/FaceStage.tsx` |
| Captura guiada com câmera | `src/components/CaptureCamera.tsx` |
| Login (mock) | `src/lib/auth.ts` |

## Como funciona o 3D

1. A foto de frente passa pelo MediaPipe Face Mesh (WebAssembly, arquivos em `public/mediapipe/`) e vira 468 pontos com profundidade.
2. Os pontos são ligados pela malha canônica do MediaPipe (898 triângulos) e a própria foto vira a textura.
3. A simulação desloca regiões da malha (lábios, malar, mandíbula, queixo, nariz) e clareia olheiras, com sliders de 0–100%.

É uma **aproximação visual**, não medição clínica — exatamente o "Nível 1" do documento conceitual. Os níveis 2 (vídeo/múltiplos ângulos) e 3 (scanner) entram depois.

## O que é demonstração (trocar na versão comercial)

- **Login**: qualquer e-mail/senha entra. Trocar por Auth.js, Clerk ou Supabase Auth.
- **Dados**: ficam só no navegador do aparelho. Para multi-dispositivo e equipe, precisa de backend (ex.: Supabase/Postgres + storage de fotos com criptografia) e adequação à LGPD.
- **Assinatura**: o fluxo de Pix Automático/cartão/boleto é simulado. Integrar com um parceiro (ex.: Asaas, Pagar.me, Mercado Pago).

## Créditos

- Malha canônica e modelo de detecção: MediaPipe (Google), licença Apache-2.0.
- Foto de exemplo (`public/demo/exemplo.jpg`): imagem sintética do material conceitual do projeto.
