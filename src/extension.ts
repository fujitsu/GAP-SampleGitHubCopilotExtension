import * as vscode from 'vscode';
import { CustomModelProvider } from './modelProvider';

export function activate(context: vscode.ExtensionContext) {
    const config = vscode.workspace.getConfiguration('fujitsuGap');
    const tenantName = config.get<string>('tenantName') || '';
    const clientId = config.get<string>('clientId');
    const contextSize = config.get<number>('contextSize', 131072);
    const maxOutputTokens = config.get<number>('maxOutputTokens', 4096);
    const enableStreaming = config.get<boolean>('enableStreaming') ?? false;

    if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1
        || !Number.isSafeInteger(contextSize) || contextSize <= maxOutputTokens) {
        vscode.window.showErrorMessage('Fujitsu GAP: Max Output Tokens must be a positive integer and Context Size must be a larger integer.');
        return;
    }

    if (!clientId) {
        vscode.window.showWarningMessage('Fujitsu GAP: 設定画面 から「Tenant Name」と「Client ID」を入力してください。');
    }

    const provider = new CustomModelProvider(context, tenantName, clientId || '', contextSize, enableStreaming, maxOutputTokens);

    context.subscriptions.push(
        vscode.lm.registerLanguageModelChatProvider(CustomModelProvider.id, provider as any)
    );

    console.log('Fujitsu Cloud Service Generative AI Platform Provider is active!');
}

export function deactivate() {}