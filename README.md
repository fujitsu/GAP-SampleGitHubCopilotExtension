# Fujitsu-GAP Copilot Custom Model 拡張機能

この拡張機能は、GitHub Copilot Chat のカスタムモデルとして「Fujitsu Cloud Service Generative AI Platform (Fujitsu-GAP)」へ接続するための VS Code 拡張機能です。

## 概要

本拡張機能をインストールすることで、VS Code の設定で `Tenant Name` と `Client ID` を設定すると、Fujitsu-GAP のカスタムモデルを Copilot Chat で利用できるようになります。

従来のように `settings.json` に複雑なエンドポイント設定や API キーを直接記述する必要はありません。認証は Azure AD B2C の対話認証（ブラウザ連携）を利用して安全に行われます。

## 動作フロー

本拡張機能を利用した際の処理の流れは以下の通りです。

```mermaid
graph TD
    subgraph "Local PC (Visual Studio Code)"
        A[Copilot Chat] --> B[Fujitsu-GAP Extension]
        B --> C{Authentication}
        C -- No Token --> D[Azure AAD Auth]
        C -- Has Token --> E[Request to GAP API]
    end

    subgraph "Fujitsu Cloud Service Generative AI Platform"
        E --> F[Takane OpenAI Compatiblity API]
        F --> G[Takane]
        G --> F
    end

    subgraph "Microsoft Azure"
        D --> H[AAD : Azure Active Directory]
    end

    F --> B
    B --> A
    D --> C
    H --> D

```

## 事前準備

本拡張機能を利用するために、以下の準備を行ってください。

1. **Azure AD 認証へのアクセス権**

* 認証に必要な「Tenant Name」および「Client ID」が発行されていることを確認してください。

## インストール方法

1. **VSIX ファイルの入手**

* 配布された `.vsix` ファイルを用意します。

2. **VS Code へのインストール**

* VS Code を起動します。
* サイドバーの「拡張機能」ビュー (Ctrl+Shift+X) を開きます。
* 右上の「...」 (その他のアクション) メニューをクリックし、**「VSIX からインストール... (Install from VSIX...)」** を選択します。
* `.vsix` ファイルを選択してインストールします。

## 設定方法

インストール後、以下の手順で接続情報を設定してください。

1. **設定画面を開く**

* `Ctrl + ,` (カンマ) を押して設定画面を開きます。
* 検索窓に **「Fujitsu-GAP」** と入力し、各設定項目を編集します。

2. **接続情報の入力**

* **tenantName**: `ga` で始まる10文字のテナント識別子を入力してください。
* **clientId**: 発行された Client ID を入力してください。形式は `yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy`（`x` は16進数）です。
* **contextSize**: 最大出力トークン数を含むコンテキストサイズです（既定値: 131072=128K）。
* **maxOutputTokens**: 最大出力トークン数です（既定値: 4096）。コンテキストサイズより小さい正の整数を指定してください。API に `max_tokens` として送信します。
* 設定変更後はウィンドウを再読み込みしてください。トークン数は概算のため、本拡張機能は入力と出力の合計上限を保証しません。
* **enableStreaming**: 応答を逐次表示する場合に `true` にしてください（既定は `false`）。設定変更後、ウィンドウを再読み込みしてください。

`settings.json` で設定する場合は、各設定キーに指定します。例：

```json
"fujitsuGap.tenantName": "<tenant-name>",
"fujitsuGap.clientId": "<client-id>"
```

以前の `fujitsuGap` オブジェクトを使用している場合は、設定画面で編集する前に、各値を対応する個別の設定キーに移し、オブジェクトを削除してください。

## 利用方法

1. **Copilot Chat を起動**

* `Ctrl + Shift + I` またはチャットパネルを開きます。

2. **モデルの選択**

* モデル選択メニューから **「Fujitsu-GAP」** グループ内の **「Fujitsu Cloud Service Generative AI Platform Custom Model」** を選択します。

3. **認証の実行（ブラウザ認証）**

* 初回利用時、またはトークン期限切れ時に、自動的にブラウザが起動します。
* 取得した ID トークンは、有効期限までメモリ内で再利用します。リフレッシュトークンによるサイレント更新は行いません。
* VS Code の再起動やウィンドウの再読み込み後は、再度ブラウザ認証が必要です。
* ブラウザのサインイン画面で、ご自身の **ID とパスワード** を入力して認証を行ってください。
* 認証が完了したらブラウザのタブを閉じ、VS Code に戻ります。

## 動作確認・モデル切り替えの確認方法

正しく Fujitsu-GAP のカスタムモデルに切り替わり、接続できているかを確認するには以下の方法を行います。

1. **チャットパネルでの選択状態の確認**
* GitHub Copilot Chat の入力欄付近にあるモデル選択ドロップダウンを開き、「Fujitsu-GAP」のカスタムモデルがアクティブ（選択状態）になっていることを確認します。


2. **テストプロンプトの送信**
* チャット上で簡単なメッセージ（例: `こんにちは` や `自己紹介をして` など）を送信します。
* 初回の場合はブラウザでの認証画面が立ち上がるため、サインインを完了させます。


3. **出力ログ（Output Channel）の確認**
* VS Code のメニューから **「表示」 > 「出力」 (View > Output)** を選択します。
* 上部のドロップダウンメニューから **「Fujitsu-GAP」**（または本拡張機能に関連する出力チャネル）を選択します。
* 認証トークンの取得成功ログや、Fujitsu-GAP API へのリクエスト・レスポンス（ステータスコード 200 OK など）が正しく出力されていることを確認できます。

### 認証の詳細診断ログ

OpenID 構成の取得が HTTP 403 で拒否された場合は、Verbose Logging が OFF でも VS Code にエラー通知します。Menlo の応答ヘッダーに拒否が明示されている場合のみ Menlo Security と表示し、それ以外は一般的なアクセス拒否として通知します。通知が表示された場合は、Windowsのプロキシ設定を確認し、VS Codeを再起動してください。

ON の間は `Fujitsu-GAP MSAL HTTP` の接頭辞で、OpenID 構成取得の HTTP ステータス、Content-Type、応答の型、必須項目の有無、形式を制限したエラーコードも記録します。HTTP 診断では URL、応答本文全体、Cookie、認証ヘッダー、トークンは記録しません。通信経路や再試行の動作は変更しません。

`fujitsuGap` の `verboseLogging` を `true` にすると、MSAL の詳細診断ログを出力します。既定は `false` で、変更はウィンドウの再読み込みなしで反映されます。

**Developer: Toggle Developer Tools** の Console で `Fujitsu-GAP MSAL` を検索してください。個人情報を含むと MSAL が判定したログは出力しません。ただし、接続先などの環境情報が含まれるため、共有前に内容を確認し、診断後は OFF に戻してください。
