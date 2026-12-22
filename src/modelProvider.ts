import * as vscode from 'vscode';
import axios from 'axios';
import { Readable } from 'stream';
import { AuthManager } from './authManager';
import { reportChatCompletionStream } from './chatStreaming';

export class CustomModelProvider implements vscode.LanguageModelChatProvider {
    static readonly name = 'Fujitsu Cloud Service Generative AI Platform Custom Model';
    static readonly id = 'Fujitsu-GAP';
    static readonly version = '1.1.1';
    static readonly family = 'fujitsu-gap';

    readonly maxInputTokens: number;
    readonly maxOutputTokens: number;

    private authManager: AuthManager;
    private tenantName: string;
    private enableStreaming: boolean;

    constructor(context: vscode.ExtensionContext, tenantName: string, clientId: string, contextSize: number, enableStreaming: boolean, maxOutputTokens: number) {
        this.tenantName = tenantName;
        this.maxInputTokens = contextSize - maxOutputTokens;
        this.maxOutputTokens = maxOutputTokens;
        this.enableStreaming = enableStreaming;
        this.authManager = new AuthManager(context, this.tenantName, clientId);
    }

    // 1. モデル情報の提供
    async provideLanguageModelChatInformation(options: any, token: vscode.CancellationToken): Promise<any[]> {
        return [{
            id: CustomModelProvider.id,
            name: CustomModelProvider.name,
            version: CustomModelProvider.version,
            family: CustomModelProvider.family,
            maxInputTokens: this.maxInputTokens,
            maxOutputTokens: this.maxOutputTokens,
            capabilities: {
                toolCalling: true,
                imageInput: true 
            },
            editTools: []
        }];
    }

    // 2. チャットレスポンスの提供
    async provideLanguageModelChatResponse(
        model: any,
        messages: readonly any[],
        options: any,
        progress: any,
        token: vscode.CancellationToken
    ): Promise<any> {
        const api = `https://${this.tenantName}.generative-ai-platform.cloud.global.fujitsu.com/api/v1/pass-through/takane/compatibility/v1/chat/completions`;

        // 履歴メッセージをOpenAI形式（テキスト・ツール呼び出し・ツール結果）に正しく変換
        const formattedMessages: any[] = [];
        for (const msg of messages) {
            const role = msg.role === vscode.LanguageModelChatMessageRole.Assistant ? 'assistant' : 'user';
            
            let textContent = '';
            let toolCalls: any[] = [];
            let toolResults: any[] = [];

            for (const part of msg.content) {
                if (part instanceof vscode.LanguageModelTextPart) {
                    textContent += part.value;
                } else if (part instanceof vscode.LanguageModelToolCallPart) {
                    toolCalls.push({
                        id: part.callId,
                        type: 'function',
                        function: {
                            name: part.name,
                            arguments: JSON.stringify(part.input)
                        }
                    });
                } else if (part instanceof vscode.LanguageModelToolResultPart) {
                    let resultText = '';
                    for (const subPart of part.content) {
                        if (subPart instanceof vscode.LanguageModelTextPart) {
                            resultText += subPart.value;
                        } else {
                            resultText += JSON.stringify(subPart);
                        }
                    }
                    toolResults.push({
                        toolCallId: part.callId,
                        content: resultText
                    });
                }
            }

            // ツールの実行結果がある場合は OpenAI の role: "tool" メッセージとして追加
            if (toolResults.length > 0) {
                for (const tr of toolResults) {
                    formattedMessages.push({
                        role: 'tool',
                        tool_call_id: tr.toolCallId,
                        content: tr.content
                    });
                }
            } else {
                const messageObj: any = {
                    role: role,
                    content: textContent || null
                };
                if (toolCalls.length > 0) {
                    messageObj.tool_calls = toolCalls;
                }
                formattedMessages.push(messageObj);
            }
        }

        const modelName = "takane";
        const requestBody: any = {
            model: modelName,
            messages: formattedMessages,
            stream: this.enableStreaming,
            max_tokens: this.maxOutputTokens
        };

        // Tool Use (tools) の定義をリクエストに追加
        if (options && options.tools && options.tools.length > 0) {
            requestBody.tools = options.tools.map((tool: any) => ({
                type: "function",
                function: {
                    name: tool.name,
                    description: tool.description,
                    parameters: tool.inputSchema
                }
            }));
            if (options.toolMode) {
                requestBody.tool_choice = 'auto';
            }
        }

        const makeRequest = async (idToken: string, signal?: AbortSignal) => {
            return await axios.post(
                api,
                requestBody,
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${idToken}`
                    },
                    ...(this.enableStreaming ? { responseType: 'stream' as const, signal } : {})
                }
            );
        };

        if (this.enableStreaming) {
            if (token.isCancellationRequested) {
                throw new vscode.CancellationError();
            }
            const controller = new AbortController();
            const cancellation = token.onCancellationRequested(() => controller.abort());
            try {
                const idToken = await this.authManager.getIdToken();
                if (token.isCancellationRequested) {
                    throw new vscode.CancellationError();
                }
                const response = await makeRequest(idToken, controller.signal);
                const contentType = response.headers['content-type'];
                if (!(response.data instanceof Readable)) {
                    throw new Error('Expected an OpenAI-compatible event stream');
                }
                if (typeof contentType !== 'string'
                    || contentType.split(';', 1)[0].trim().toLowerCase() !== 'text/event-stream') {
                    response.data.destroy();
                    throw new Error('Expected an OpenAI-compatible event stream');
                }
                await reportChatCompletionStream(response.data, progress);
                return;
            } catch (error) {
                if (axios.isAxiosError(error) && error.response?.data instanceof Readable) {
                    error.response.data.destroy();
                }
                if (token.isCancellationRequested) {
                    throw new vscode.CancellationError();
                }
                throw error;
            } finally {
                cancellation.dispose();
            }
        }

        let responseText = '';
        let toolCalls: any[] = [];

        try {
            // AuthManager 内で有効期限まで ID トークンを再利用
            const idToken = await this.authManager.getIdToken();
            const response = await makeRequest(idToken);
            const choice = response.data.choices?.[0];
            responseText = choice?.message?.content || '';
            toolCalls = choice?.message?.tool_calls || [];
        } catch (error: any) {
            throw new Error(`API request failed: ${error.response?.data ? JSON.stringify(error.response.data) : error.message}`);
        }

        // モデルからツール呼び出しが要求された場合
        if (toolCalls && toolCalls.length > 0 && progress && typeof progress.report === 'function') {
            for (const toolCall of toolCalls) {
                try {
                    progress.report(new vscode.LanguageModelToolCallPart(
                        toolCall.id,
                        toolCall.function.name,
                        JSON.parse(toolCall.function.arguments || '{}')
                    ));
                } catch (e) {}
            }
        }

        // 通常テキスト応答がある場合
        if (responseText && progress && typeof progress.report === 'function') {
            try {
                progress.report(new vscode.LanguageModelTextPart(responseText));
            } catch (e) {}
        }

        return {
            stream: (async function* () {
                if (responseText) {
                    yield new vscode.LanguageModelTextPart(responseText);
                }
            })(),
            text: responseText
        };
    }

    // 3. トークン数の計算
    async provideTokenCount(model: any, text: any, token: vscode.CancellationToken): Promise<number> {
        let content = '';
        if (typeof text === 'string') {
            content = text;
        } else if (text && typeof text.content === 'string') {
            content = text.content;
        }
        return Math.ceil(content.length / 4);
    }
}