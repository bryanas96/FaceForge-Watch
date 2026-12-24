# FaceForge Watch

[English](README.md) | **Português**

Editor visual de mostradores (watch faces) para relógios Garmin. Você monta o layout no navegador, arrastando campos de dados, e o FaceForge gera o projeto Connect IQ em Monkey C. Ele também compila o `.prg` pronto para instalar no relógio.

## O que ele faz

- **Editor visual:** arraste campos para o mostrador, ajuste posição, cor, tamanho e indicadores de progresso (barra, arco ou anel). O preview usa as fontes e a resolução reais de cada relógio.
- **Imagem de fundo:** uma imagem atrás de todos os campos. Envie um PNG, JPEG, WebP ou SVG, ou comece pela arte embutida (identidade de Euler, e<sup>iπ</sup> + 1). Tamanho, posição e opacidade são ajustáveis. Nas telas de 64 cores (Forerunner 255, Fenix 7) o preview já mostra a imagem reduzida à paleta do relógio, com pontilhado (dither) opcional para fotos. Nos relógios AMOLED a imagem some no modo sempre ligado, para respeitar os limites de burn-in da Garmin.
- **Ícones nos campos:** 31 ícones (frequência cardíaca, Body Battery, SpO2, sono, andares…) desenhados ao lado do valor, na cor do campo, iguais no preview e no relógio.
- **7 modelos prontos:** Minimalist, Sport, Triathlete, Tri Week, Outdoor, Health e Race Day.
- **Exportar `.zip`:** baixa o projeto Connect IQ completo (manifest, código-fonte, recursos), para abrir no VS Code com a extensão Monkey C.
- **Compilar `.prg`:** o servidor roda o compilador da Garmin e devolve o arquivo pronto para copiar para o relógio.
- **Salvamento automático:** o layout fica salvo no navegador. Dados corrompidos são reparados ao carregar, e o original vai para um backup.

### Relógios suportados

| Relógio | Tela |
|---|---|
| Forerunner 165 | 390×390 |
| Forerunner 255 Music | 260×260 |
| Forerunner 265 | 416×416 |
| Forerunner 965 | 454×454 |
| Fenix 7 | 260×260 |
| Fenix 7S | 240×240 |
| Epix Gen 2 | 416×416 |
| Venu 3 | 454×454 |
| Vivoactive 5 | 390×390 |

Ao trocar de relógio no editor, o layout é redimensionado para a nova tela.

### Campos de dados

| Grupo | Campos |
|---|---|
| Hora e data | Hora, data, alarme, nascer e pôr do sol |
| Saúde | Frequência cardíaca, SpO2, estresse, Body Battery, respiração, Sleep Score, VFC (HRV) |
| Condicionamento | Passos, calorias, andares, minutos de intensidade, VO2 máx., tempo de recuperação, status de treino, carga de treino |
| Semana | Distância semanal por esporte, duração semanal, meta semanal, contagem regressiva para prova |
| Ambiente | Clima, temperatura, índice UV, umidade |
| Aparelho | Bateria, notificações, Bluetooth, não perturbe, texto livre |

## Rodando no Windows

### Pré-requisitos (uma vez só)

1. **[mise](https://mise.jdx.dev)**, que instala Node e Java:
   ```powershell
   mise install node@24 java@temurin-21
   ```
2. **Connect IQ SDK:** instale pelo [SDK Manager da Garmin](https://developer.garmin.com/connect-iq/sdk/) e baixe os modelos de relógio que for usar. O FaceForge acha o SDK sozinho.
3. **Chave de assinatura** (só para o botão "Compile .prg"). O compilador exige uma chave RSA no formato PKCS#8 DER:
   ```bash
   mkdir -p ~/.faceforge
   openssl genrsa -out ~/.faceforge/developer_key.pem 4096
   openssl pkcs8 -topk8 -inform PEM -outform DER -nocrypt \
     -in ~/.faceforge/developer_key.pem -out ~/.faceforge/developer_key.der
   ```
   Guarde essa chave e faça backup. Ela fica fora do repositório e identifica seus apps.

### Subir o portal

Na pasta do projeto:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1           # instala, compila e abre o navegador
powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1 -NoBuild  # só sobe o servidor
```

O portal abre em **http://localhost:8080**. Por segurança, ele só aceita conexões do próprio computador.

## Instalando no relógio

1. No editor, escolha o seu relógio e clique em **Compile .prg**.
2. Conecte o relógio ao computador pelo cabo USB.
3. Copie o `.prg` para a pasta `GARMIN/Apps` do relógio.
4. Desconecte e escolha o mostrador no relógio (no Forerunner: segure UP › Mostrador).

## De onde vêm os dados

Os campos leem os dados do próprio relógio. Quase todos usam as *Complications* do Connect IQ (API 4.2+), com outra API do relógio como reserva. Quando um dado não existe no aparelho, o campo mostra `--`.

| Dado | Fonte |
|---|---|
| Distância semanal de corrida e pedal | Totais semanais da própria Garmin (batem com o Garmin Connect) |
| Natação, caminhada e esqui na semana; duração e meta semanal | Soma das atividades da semana no histórico do relógio |
| Body Battery, estresse, SpO2, respiração, recuperação, status de treino | Complications, com reserva em `ActivityMonitor` e `SensorHistory` |

**Limitações da Garmin:**

- **Sleep Score** exige a API 6.0.2. Os relógios da lista estão na 5.2, então ele mostra `--`. O código já tenta ler o dado e passa a funcionar sozinho se a Garmin atualizar o firmware.
- **VFC (HRV), carga de treino e calorias semanais** não têm API para mostradores.
- **Treinos multiesporte** (triathlon gravado como uma atividade só) contam como uma atividade e não são divididos em natação, pedal e corrida nas somas do histórico.

## Desenvolvimento

É um monorepo pnpm:

```
artifacts/faceforge     Editor (React + Vite + Tailwind)
artifacts/api-server    API Express: /api/generate (zip), /api/compile (.prg), /api/health
lib/api-zod             Schema do layout (Zod) e dados dos relógios, compartilhados entre editor e API
lib/api-spec            Especificação OpenAPI
scripts/                start-local.ps1 (Windows) e setup-connectiq-sdk.sh (Linux)
```

Arquivos principais:

- [lib/api-zod/src/layoutConfig.ts](lib/api-zod/src/layoutConfig.ts): o schema do layout. Tudo o que chega ao gerador passa por ele.
- [lib/api-zod/src/garminDevices.ts](lib/api-zod/src/garminDevices.ts): resolução, fontes e ícones de cada relógio, e a geometria das barras e arcos. Editor e gerador usam os mesmos valores, então o preview bate com o relógio.
- [lib/api-zod/src/fieldIcons.ts](lib/api-zod/src/fieldIcons.ts): os ícones ao lado dos valores dos campos (do [Lucide](https://lucide.dev), ISC). O editor desenha em SVG e o gerador exporta as mesmas formas como bitmap.
- [artifacts/api-server/src/routes/generate.ts](artifacts/api-server/src/routes/generate.ts): o gerador de Monkey C.

Comandos (com Node 24 ativo, por exemplo dentro de `mise exec node@24 --`):

```bash
corepack pnpm@10 install
corepack pnpm@10 run typecheck
corepack pnpm@10 --filter @workspace/faceforge --filter @workspace/api-server run build
corepack pnpm@10 run test
```

O `test` roda os testes da API (`artifacts/api-server/src/__tests__`, poucos segundos, sem precisar do SDK): cada layout de fixture em cada relógio, entradas hostis, a imagem de fundo, as rotas HTTP e o limite de compilação. As fixtures em `__tests__/fixtures` são layouts que já foram compilados com o SDK real. Para compilar também alguns projetos com o `monkeyc` (uns 2 minutos, precisa de Java e do SDK), defina `FACEFORGE_SDK_TESTS=1`.

Para desenvolver o editor com recarga automática, rode a API (`artifacts/api-server`, porta 8080) e `pnpm --filter @workspace/faceforge run dev` (porta 5173). O Vite repassa `/api` para a API.

### Variáveis de ambiente (opcionais)

| Variável | Padrão |
|---|---|
| `PORT` | `8080` (API) / `5173` (Vite) |
| `HOST` | `127.0.0.1` (`0.0.0.0` no Replit) |
| `CONNECTIQ_SDK_PATH` | SDK escolhido no SDK Manager; `/opt/connectiq-sdk` no Linux |
| `CONNECTIQ_KEY_PATH` | `~/.faceforge/developer_key.der` |
| `STATIC_DIR` | `artifacts/faceforge/dist/public` |
| `COMPILE_RATE_LIMIT` | `10`: compilações por cliente por minuto (`0` desliga) |
| `COMPILE_MAX_CONCURRENT` | `2`: compilações rodando ao mesmo tempo, cada uma é um processo Java (`0` desliga) |
| `TRUST_PROXY` | não definido. Atrás de um proxy reverso, o número de saltos (ex.: `1`), para o limite enxergar o IP real do cliente |

No Linux, `scripts/setup-connectiq-sdk.sh` instala o SDK e gera a chave.
