# Fujitsu-GAP Copilot Custom Model
日本語説明文は[後半](#japanese-description)にあります。

## English Description
This extension integrates Azure AD authentication for the GitHub Copilot Chat custom model, allowing users to leverage the Fujitsu-GAP custom model within VS Code.

## Features

- **Azure AD Integration**: Secure authentication using Azure Active Directory.
- **Custom Model Support**: Specifically designed for the Fujitsu-GAP custom model.
- **Configurable Tokens**: Adjust the context size via settings.

## Configuration

To use this extension, please configure the following settings in VS Code:

- `tenantName`: Your 10-character tenant identifier starting with `ga`.
- `clientId`: Your issued Client ID, in the format `yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy`, where `y` is a hexadecimal digit.
- `contextSize`: Context size including the output allowance (default: 131072=128K). 
- `maxOutputTokens`: Maximum output tokens (default: 4096), sent to the API as `max_tokens`. Must be a positive integer less than the context size.
- `enableStreaming`: Set to `true` to stream responses (default: `false`).
- `verboseLogging`: Set to `true` to enable MSAL verbose logs in the Developer Tools console (default: `false`). Changes apply without reloading. Filter for `Fujitsu-GAP MSAL`. PII logging is disabled; review logs before sharing and turn off after troubleshooting.

Reload the window after changing settings other than `verboseLogging`. Token counting is approximate, so this extension does not guarantee the combined limit.

When editing `settings.json`, use individual setting keys:

```json
"fujitsuGap.tenantName": "<tenant-name>",
"fujitsuGap.clientId": "<client-id>"
```

## Getting Started

1. Install the extension.
2. Open VS Code Settings (`Ctrl+,`).
3. Search for `Fujitsu-GAP` and fill in your tenant and client details.
4. Start chatting:
    - Open Copilot Chat.
    - In the model selection menu, select **"Fujitsu Cloud Service Generative AI Platform Custom Model"** from the **"Fujitsu-GAP"** group.

## Verification & Troubleshooting

OpenID metadata HTTP 403 responses show a VS Code error notification even when verbose logging is off. Menlo Security is identified only when its response headers explicitly indicate a block. Identical notifications are suppressed for 60 seconds; an HTTP 2xx response resets suppression.

With verbose logging enabled, `Fujitsu-GAP MSAL HTTP` entries summarize OpenID metadata responses: HTTP status, content type, body type, required field presence, and a restricted-format error code. HTTP diagnostics do not log URLs, full bodies, cookies, authentication headers, or tokens, and do not change transport or retries.

To verify that the model has successfully switched and is communicating properly:

1. **Check Model Selection**
   - Ensure the Fujitsu-GAP custom model is active in the GitHub Copilot Chat model selection dropdown.
2. **Send a Test Prompt**
   - Send a simple message (e.g., `Hello` or `Introduce yourself`). Complete the browser authentication popup if prompted.
3. **Check Output Logs**
   - Open **View > Output** in VS Code.
   - Select **"Fujitsu-GAP"** from the top dropdown menu to confirm successful token acquisition and API responses (200 OK).

---
<a id="japanese-description"></a>
## 日本語説明文
この拡張機能は、GitHub Copilot Chat のカスタムモデルとして Azure AD 認証を統合し、VS Code 内で Fujitsu-GAP カスタムモデルを利用可能にします。

### 特徴

- **Azure AD 連携**: Azure Active Directory を使用した安全な認証。
- **カスタムモデル対応**: Fujitsu-GAP カスタムモデルに特化した設計。
- **トークン設定**: 設定からコンテキストサイズを調整可能。

### 設定方法

本拡張機能を利用するには、VS Code で以下の設定を行ってください：

- `tenantName`: `ga` で始まる10文字のテナント識別子。
- `clientId`: 発行された Client ID。形式は `yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy`（`y` は16進数）です。
- `contextSize`: 出力枠を含むコンテキストサイズ（既定値: 131072=128K）。
- `maxOutputTokens`: 最大出力トークン数（既定値: 4096）。コンテキストサイズより小さい正の整数を指定してください。API に `max_tokens` として送信します。
- `enableStreaming`: 応答を逐次表示する場合に `true` にします（既定は `false`）。
- `verboseLogging`: `true` にすると MSAL の詳細診断ログを開発者ツールの Console に出力します（既定は `false`）。再読み込みなしで反映されます。`Fujitsu-GAP MSAL` で検索してください。個人情報を含むと MSAL が判定したログは除外しますが、共有前に内容を確認し、診断後は `false` に戻してください。

`verboseLogging` 以外の設定変更後はウィンドウを再読み込みしてください。トークン数は概算のため、本拡張機能は入力と出力の合計上限を保証しません。

`settings.json` で設定する場合は、各設定キーに指定します。例：

```json
"fujitsuGap.tenantName": "<tenant-name>",
"fujitsuGap.clientId": "<client-id>"
```

### はじめに

1. 拡張機能をインストールします。
2. VS Code の設定 (`Ctrl+,`) を開きます。
3. `Fujitsu-GAP` を検索し、テナント名とクライアント ID を入力します。
4. チャットを開始します：
    - Copilot Chat を開きます。
    - モデル選択メニューから、**「Fujitsu-GAP」** グループ内の **「Fujitsu Cloud Service Generative AI Platform Custom Model」** を選択します。

### 動作確認・モデル切り替えの確認方法

OpenID 構成取得の HTTP 403 は詳細ログが OFF でもエラー通知します。Menlo の応答ヘッダーで拒否を確認できた場合のみ Menlo Security と表示します。通知が表示された場合は、Windows のプロキシ設定を確認し、VS Code を再起動してください。同じ通知は60秒間抑制し、HTTP 2xx の応答後は抑制を解除します。

詳細ログが ON の間は `Fujitsu-GAP MSAL HTTP` に OpenID 構成取得の HTTP ステータス、Content-Type、応答の型、必須項目の有無、形式を制限したエラーコードも出力します。HTTP 診断では URL、応答本文全体、Cookie、認証ヘッダー、トークンは記録せず、通信経路や再試行は変更しません。

正しく Fujitsu-GAP のカスタムモデルに切り替わり、接続できているかを確認するには以下の手順を行います：

1. **チャットパネルでの選択状態の確認**
   - GitHub Copilot Chat のモデル選択ドロップダウンを開き、Fujitsu-GAP のカスタムモデルが選択されていることを確認します。
2. **テストプロンプトの送信**
   - チャット上で簡単なメッセージ（例: `こんにちは`）を送信し、初回の場合はブラウザ認証を完了させます。
3. **出力ログの確認**
   - VS Code のメニューから **「表示」 > 「出力」** を選択します。
   - 上部のドロップダウンから **「Fujitsu-GAP」** を選択し、認証成功や API リクエストのログが出力されていることを確認します。

