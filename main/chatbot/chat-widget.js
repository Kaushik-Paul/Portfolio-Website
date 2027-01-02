(function () {
    const LOCAL_API_BASE_URL = 'http://127.0.0.1:8000';
    const PRODUCTION_API_BASE_URL = 'https://api.ai-chat.pp.ua';
    const PRODUCTION_SECRET_CONFIG_URL = '/api/chatbot/config';
    const FULL_CHAT_URL = 'https://www.ai-chat.pp.ua/';
    const MARKDOWN_LIBRARIES = [
        {
            globalName: 'marked',
            src: 'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js',
        },
        {
            globalName: 'DOMPurify',
            src: 'https://cdn.jsdelivr.net/npm/dompurify@3.1.7/dist/purify.min.js',
        },
    ];
    const currentScript = document.currentScript;
    const WIDGET_MARKUP_URL = currentScript
        ? new URL('chat-widget.html', currentScript.src).toString()
        : 'chatbot/chat-widget.html';
    function getChatConfig() {
        const externalConfig = window.KAUSHIK_CHAT_CONFIG || {};
        const hostname = window.location.hostname;
        const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';

        return {
            apiBaseUrl: externalConfig.apiBaseUrl || (isLocalHost ? LOCAL_API_BASE_URL : PRODUCTION_API_BASE_URL),
            healthApiKey: externalConfig.healthApiKey || externalConfig.apiKey || '',
            chatApiKey: externalConfig.chatApiKey || externalConfig.apiKey || '',
            secretConfigUrl: externalConfig.secretConfigUrl || (isLocalHost ? '' : PRODUCTION_SECRET_CONFIG_URL),
        };
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function linkifyEscapedText(value) {
        return value.replace(
            /(https?:\/\/[^\s<]+|[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,})/g,
            function (match) {
                const isEmail = match.indexOf('@') > -1 && !match.startsWith('http');
                const href = isEmail ? `mailto:${match}` : match;
                return `<a href="${href}" target="_blank" rel="noopener noreferrer">${match}</a>`;
            }
        );
    }

    function formatContent(content) {
        const escaped = escapeHtml(content || '');
        return linkifyEscapedText(escaped);
    }

    function loadScriptOnce(src, globalName) {
        if (window[globalName]) return Promise.resolve();

        const existingScript = document.querySelector(`script[data-chat-widget-lib="${globalName}"]`);
        if (existingScript) {
            return new Promise((resolve, reject) => {
                existingScript.addEventListener('load', resolve, { once: true });
                existingScript.addEventListener('error', reject, { once: true });
            });
        }

        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.defer = true;
            script.dataset.chatWidgetLib = globalName;
            script.addEventListener('load', resolve, { once: true });
            script.addEventListener('error', reject, { once: true });
            document.head.appendChild(script);
        });
    }

    function loadMarkdownLibraries() {
        return Promise.all(
            MARKDOWN_LIBRARIES.map(library => loadScriptOnce(library.src, library.globalName))
        );
    }

    function canRenderMarkdown() {
        return Boolean(window.marked && window.DOMPurify);
    }

    function setExternalLinkBehavior(container) {
        container.querySelectorAll('a[href]').forEach(link => {
            const href = link.getAttribute('href') || '';
            if (/^(https?:|mailto:|tel:)/i.test(href)) {
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
            }
        });
    }

    function formatMarkdownContent(content) {
        if (!canRenderMarkdown()) {
            return `<div class="chat-widget__plain-text">${formatContent(content)}</div>`;
        }

        try {
            const markedApi = window.marked;
            if (typeof markedApi.setOptions === 'function') {
                markedApi.setOptions({
                    gfm: true,
                    breaks: true,
                });
            }

            const parsed = typeof markedApi.parse === 'function'
                ? markedApi.parse(content || '')
                : markedApi(content || '');
            return window.DOMPurify.sanitize(parsed, {
                USE_PROFILES: { html: true },
                ADD_ATTR: ['target', 'rel'],
                FORBID_TAGS: ['img', 'svg', 'math', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
            });
        } catch (error) {
            return `<div class="chat-widget__plain-text">${formatContent(content)}</div>`;
        }
    }

    function formatTime(timestamp) {
        const date = timestamp ? new Date(timestamp) : new Date();
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function autosizeInput(input) {
        input.style.height = 'auto';
        input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
    }

    function clamp(value, min, max) {
        return Math.min(Math.max(value, min), max);
    }

    function renderMessageContent(contentEl, role, content) {
        contentEl.innerHTML = role === 'assistant'
            ? formatMarkdownContent(content)
            : formatContent(content);
        setExternalLinkBehavior(contentEl);
    }

    function createMessageElement(message) {
        const row = document.createElement('div');
        row.className = `chat-widget__message-row chat-widget__message-row--${message.role}`;

        if (message.role === 'assistant') {
            const avatar = document.createElement('div');
            avatar.className = 'chat-widget__mini-avatar';
            avatar.innerHTML = '<i class="fas fa-robot" aria-hidden="true"></i>';
            row.appendChild(avatar);
        }

        const bubble = document.createElement('div');
        bubble.className = 'chat-widget__bubble';

        const content = document.createElement('div');
        content.className = message.role === 'assistant'
            ? 'chat-widget__markdown'
            : 'chat-widget__plain-text';
        renderMessageContent(content, message.role, message.content);
        bubble.appendChild(content);

        const time = document.createElement('span');
        time.className = 'chat-widget__time';
        time.textContent = formatTime(message.timestamp);
        bubble.appendChild(time);
        row.appendChild(bubble);

        return row;
    }

    function updateMessageElement(row, message) {
        const content = row.querySelector('.chat-widget__markdown, .chat-widget__plain-text');
        if (content) {
            renderMessageContent(content, message.role, message.content);
        }
        if (message.timestamp) {
            const time = row.querySelector('.chat-widget__time');
            if (time) time.textContent = formatTime(message.timestamp);
        }
    }

    function createTypingElement() {
        const row = document.createElement('div');
        row.className = 'chat-widget__message-row chat-widget__message-row--assistant';
        row.dataset.typing = 'true';
        row.innerHTML = [
            '<div class="chat-widget__mini-avatar"><i class="fas fa-robot" aria-hidden="true"></i></div>',
            '<div class="chat-widget__bubble"><div class="chat-widget__typing" aria-label="Assistant typing">',
            '<span></span><span></span><span></span>',
            '</div><p class="chat-widget__typing-status" hidden></p></div>',
        ].join('');
        return row;
    }

    // Reads the chat events. onText gets the whole reply so far; the returned reply is the final one.
    async function readChatReply(response, { onText, onStatus }) {
        const contentType = response.headers.get('content-type') || '';
        if (!response.body || !contentType.includes('text/event-stream')) return response.json();

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let text = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) throw new Error('Reply ended early');
            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split('\n\n');
            buffer = events.pop();

            let dirty = false;
            for (const raw of events) {
                if (!raw.startsWith('data: ')) continue;
                const event = JSON.parse(raw.slice(6));
                if (event.type === 'done') return event;
                if (event.type === 'error') throw new Error('Reply failed');
                if (event.type === 'status') {
                    if (dirty) {
                        onText(text);
                        dirty = false;
                    }
                    onStatus(event.text);
                } else {
                    text = event.type === 'replace' ? event.text : text + event.text;
                    dirty = true;
                }
            }
            if (dirty) onText(text);
        }
    }

    function initChatWidget(root) {
        const widget = root.querySelector('#chat-widget');
        const panel = root.querySelector('#chat-widget-panel');
        const fab = root.querySelector('#chat-widget-fab');
        const closeButton = root.querySelector('#chat-widget-close');
        const clearButton = root.querySelector('#chat-widget-clear');
        const sheetHandle = root.querySelector('.chat-widget__sheet-handle');
        const backdrop = root.querySelector('#chat-widget-backdrop');
        const messagesEl = root.querySelector('#chat-widget-messages');
        const form = root.querySelector('#chat-widget-form');
        const input = root.querySelector('#chat-widget-input');
        const sendButton = root.querySelector('#chat-widget-send');
        const actions = root.querySelector('#chat-widget-actions');
        const quickActions = root.querySelector('#chat-widget-quick-actions');
        if (actions && quickActions) {
            // Same actions above the input, for when the intro has scrolled away.
            quickActions.append(...Array.from(actions.children, action => action.cloneNode(true)));
        }
        const chips = Array.from(root.querySelectorAll('.chat-widget__chip'));
        const drafts = chips.map(chip => chip.dataset.draft).filter(Boolean);

        if (!widget || !panel || !fab || !messagesEl || !form || !input || !sendButton) return;

        let messages = [];
        let sessionId = '';
        let isSending = false;
        let warmupStarted = false;
        let warmupComplete = false;
        let warmupPromise = null;
        let conversationVersion = 0;
        let requestController = null;
        let markdownLibrariesLoaded = false;
        let markdownLibrariesPromise = null;
        const chatConfig = getChatConfig();
        let chatConfigLoaded = !chatConfig.secretConfigUrl;
        let chatConfigPromise = null;
        const mobileSheetQuery = window.matchMedia('(max-width: 767px)');
        const initialInputPlaceholder = input.getAttribute('placeholder') || '';

        const isNearBottom = () => (
            messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight <= 48
        );

        const scrollToBottom = () => {
            messagesEl.scrollTop = messagesEl.scrollHeight;
        };

        const getMobileSheetBounds = () => {
            const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 720;
            const minHeight = Math.min(448, Math.max(320, viewportHeight - 84));
            const maxHeight = Math.max(minHeight, viewportHeight - 12);
            return { minHeight, maxHeight };
        };

        const normalizeMobileSheetHeight = () => {
            if (!mobileSheetQuery.matches) {
                panel.style.removeProperty('--chat-mobile-sheet-height');
                return;
            }

            const currentHeight = panel.getBoundingClientRect().height;
            const { minHeight, maxHeight } = getMobileSheetBounds();
            const nextHeight = clamp(currentHeight || maxHeight * 0.78, minHeight, maxHeight);
            panel.style.setProperty('--chat-mobile-sheet-height', `${Math.round(nextHeight)}px`);
        };

        const updateQuickActions = () => {
            if (quickActions) quickActions.hidden = messages.length === 0;
        };

        const renderMessages = () => {
            updateQuickActions();
            Array.from(messagesEl.querySelectorAll('.chat-widget__message-row')).forEach(node => node.remove());
            messages.forEach(message => {
                messagesEl.appendChild(createMessageElement(message));
            });
            if (messages.length) scrollToBottom();
        };

        const ensureMarkdownLibraries = () => {
            if (markdownLibrariesLoaded) return Promise.resolve();
            if (markdownLibrariesPromise) return markdownLibrariesPromise;

            markdownLibrariesPromise = loadMarkdownLibraries().then(() => {
                markdownLibrariesLoaded = true;
                if (messages.length && !isSending) {
                    renderMessages();
                }
            }).catch(() => {
                markdownLibrariesLoaded = false;
            }).finally(() => {
                markdownLibrariesPromise = null;
            });

            return markdownLibrariesPromise;
        };

        const isWarmupBlocking = () => warmupStarted && !warmupComplete;

        const ensureChatConfig = () => {
            if (chatConfigLoaded) return Promise.resolve();
            if (chatConfigPromise) return chatConfigPromise;

            chatConfigPromise = fetch(chatConfig.secretConfigUrl, {
                method: 'GET',
                cache: 'no-store',
            }).then(response => {
                if (!response.ok) {
                    throw new Error(`Chat config request failed with status ${response.status}`);
                }
                return response.json();
            }).then(config => {
                chatConfig.healthApiKey = config.healthApiKey || chatConfig.healthApiKey;
                chatConfig.chatApiKey = config.chatApiKey || chatConfig.chatApiKey;
                chatConfigLoaded = true;
            }).catch(() => {
                chatConfigLoaded = true;
            }).finally(() => {
                chatConfigPromise = null;
            });

            return chatConfigPromise;
        };

        const updateComposerState = () => {
            const warmupBlocking = isWarmupBlocking();
            sendButton.disabled = isSending || warmupBlocking || !input.value.trim();
            input.disabled = isSending;
            input.setAttribute(
                'placeholder',
                warmupBlocking ? 'Warming up the assistant...' : initialInputPlaceholder
            );
            chips.forEach(chip => {
                chip.disabled = isSending || warmupBlocking;
            });
        };

        const startWarmup = () => {
            if (warmupComplete) return Promise.resolve();
            if (warmupPromise) return warmupPromise;

            warmupStarted = true;
            widget.dataset.warming = 'true';
            updateComposerState();

            warmupPromise = ensureChatConfig().then(() => {
                const healthHeaders = chatConfig.healthApiKey ? { 'x-api-key': chatConfig.healthApiKey } : {};
                return fetch(`${chatConfig.apiBaseUrl}/health`, {
                    method: 'GET',
                    headers: healthHeaders,
                    cache: 'no-store',
                });
            }).catch(() => {
                // Warm-up should never permanently block the recruiter from trying the chat.
            }).finally(() => {
                warmupComplete = true;
                warmupPromise = null;
                widget.dataset.warming = 'false';
                updateComposerState();
            });

            return warmupPromise;
        };

        const setOpen = (isOpen) => {
            widget.dataset.open = isOpen ? 'true' : 'false';
            panel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
            fab.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            fab.setAttribute('aria-label', isOpen ? 'Minimize Kaushik AI Assistant' : 'Open Kaushik AI Assistant');
            document.body.classList.toggle('chat-widget-open', isOpen);
            if (isOpen) {
                startWarmup();
                ensureMarkdownLibraries();
                // On phones, focusing immediately pops the keyboard over the sheet; let the user tap in.
                if (!mobileSheetQuery.matches) {
                    setTimeout(() => input.focus(), 120);
                }
                if (messages.length) scrollToBottom();
            }
        };

        const setSending = (sending) => {
            isSending = sending;
            updateComposerState();
        };

        const appendMessage = (role, content) => {
            const message = {
                role,
                content,
                timestamp: new Date().toISOString(),
            };
            messages.push(message);
            updateQuickActions();
            messagesEl.appendChild(createMessageElement(message));
            if (role === 'assistant' && !markdownLibrariesLoaded) {
                ensureMarkdownLibraries();
            }
            scrollToBottom();
            return message;
        };

        const startDraft = (draft) => {
            if (isSending) return;
            // Keep anything already typed, such as a job description pasted first.
            const isUntouchedDraft = drafts.some(text => text.trim() === input.value.trim());
            const typed = isUntouchedDraft ? '' : input.value;
            input.value = typed.startsWith(draft) ? typed : draft + typed;
            autosizeInput(input);
            updateComposerState();
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length);
        };

        const sendMessage = async (content, { keepInput = false } = {}) => {
            const messageText = String(content || '').trim();
            if (!messageText || isSending || isWarmupBlocking()) return;

            const activeConversationVersion = conversationVersion;
            const controller = new AbortController();
            requestController = controller;
            appendMessage('user', messageText);
            if (!keepInput) input.value = '';
            autosizeInput(input);
            setSending(true);

            const typingEl = createTypingElement();
            messagesEl.appendChild(typingEl);
            scrollToBottom();

            let streamedEl = null;
            let lastStreamedText = '';
            const showPartialReply = (text) => {
                if (activeConversationVersion !== conversationVersion) return;
                const shouldFollow = isNearBottom();
                if (!text) {
                    if (streamedEl) streamedEl.hidden = true;
                    typingEl.hidden = false;
                    if (shouldFollow) scrollToBottom();
                    return;
                }

                typingEl.hidden = true;
                if (!streamedEl) {
                    streamedEl = createMessageElement({ role: 'assistant', content: text });
                    messagesEl.appendChild(streamedEl);
                } else {
                    streamedEl.hidden = false;
                    if (text !== lastStreamedText) {
                        updateMessageElement(streamedEl, { role: 'assistant', content: text });
                    }
                }
                lastStreamedText = text;
                if (shouldFollow) scrollToBottom();
            };
            const showStatus = (text) => {
                if (activeConversationVersion !== conversationVersion) return;
                const shouldFollow = isNearBottom();
                const statusEl = typingEl.querySelector('.chat-widget__typing-status');
                statusEl.textContent = text;
                statusEl.hidden = false;
                if (shouldFollow) scrollToBottom();
            };

            try {
                await ensureChatConfig();

                const headers = {
                    'Content-Type': 'application/json',
                };
                if (chatConfig.chatApiKey) {
                    headers['x-api-key'] = chatConfig.chatApiKey;
                }

                const response = await fetch(`${chatConfig.apiBaseUrl}/chat`, {
                    method: 'POST',
                    headers,
                    signal: controller.signal,
                    body: JSON.stringify({
                        message: messageText,
                        session_id: sessionId || undefined,
                        stream: true,
                    }),
                });

                if (!response.ok) {
                    throw new Error(`Chat request failed with status ${response.status}`);
                }

                const data = await readChatReply(response, { onText: showPartialReply, onStatus: showStatus });
                if (activeConversationVersion !== conversationVersion) return;

                if (data.session_id) {
                    sessionId = data.session_id;
                }

                const finalText = data.response || 'I received that, but I could not generate a response.';
                if (streamedEl) {
                    const shouldFollow = isNearBottom();
                    const finalMessage = {
                        role: 'assistant',
                        content: finalText,
                        timestamp: new Date().toISOString(),
                    };
                    messages.push(finalMessage);
                    updateQuickActions();
                    streamedEl.hidden = false;
                    if (finalText !== lastStreamedText || !markdownLibrariesLoaded) {
                        updateMessageElement(streamedEl, finalMessage);
                    } else {
                        const timeEl = streamedEl.querySelector('.chat-widget__time');
                        if (timeEl) timeEl.textContent = formatTime(finalMessage.timestamp);
                    }
                    streamedEl = null;
                    if (!markdownLibrariesLoaded) {
                        ensureMarkdownLibraries();
                    }
                    if (shouldFollow) scrollToBottom();
                } else {
                    appendMessage('assistant', finalText);
                }
            } catch (error) {
                if (error.name === 'AbortError' || activeConversationVersion !== conversationVersion) return;

                if (streamedEl) {
                    streamedEl.remove();
                    streamedEl = null;
                }
                appendMessage(
                    'assistant',
                    `I could not reach the assistant right now. You can still open the full chat here: ${FULL_CHAT_URL}`
                );
            } finally {
                typingEl.remove();
                if (streamedEl) streamedEl.remove();
                if (requestController === controller) {
                    requestController = null;
                }
                if (activeConversationVersion === conversationVersion) {
                    setSending(false);
                    input.focus();
                }
            }
        };

        fab.addEventListener('click', () => {
            setOpen(widget.dataset.open !== 'true');
        });

        closeButton.addEventListener('click', () => {
            setOpen(false);
        });

        if (backdrop) {
            backdrop.addEventListener('click', () => {
                setOpen(false);
            });
        }

        clearButton.addEventListener('click', () => {
            conversationVersion += 1;
            if (requestController) {
                requestController.abort();
                requestController = null;
            }
            messages = [];
            sessionId = '';
            renderMessages();
            setSending(false);
            autosizeInput(input);
            input.focus();
        });

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            sendMessage(input.value);
        });

        input.addEventListener('input', () => {
            autosizeInput(input);
            updateComposerState();
        });

        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                event.preventDefault();
                sendMessage(input.value);
            }
        });

        chips.forEach(chip => {
            chip.addEventListener('click', () => {
                setOpen(true);
                if (chip.dataset.draft) {
                    startDraft(chip.dataset.draft);
                    return;
                }
                sendMessage(chip.dataset.prompt || chip.textContent, { keepInput: true });
            });
        });

        // Page buttons marked with data-chat-open open the widget (and optionally ask a question).
        // They are links to the full-screen chat, so they still work if the widget never loads.
        document.addEventListener('click', (event) => {
            const trigger = event.target.closest('[data-chat-open]');
            if (!trigger || root.contains(trigger)) return;
            event.preventDefault();
            setOpen(true);
            if (trigger.dataset.chatPrompt) sendMessage(trigger.dataset.chatPrompt);
        });

        if (sheetHandle) {
            sheetHandle.addEventListener('pointerdown', (event) => {
                if (!mobileSheetQuery.matches || widget.dataset.open !== 'true') return;

                event.preventDefault();
                const pointerId = event.pointerId;
                const startY = event.clientY;
                const startHeight = panel.getBoundingClientRect().height;
                const { minHeight, maxHeight } = getMobileSheetBounds();

                widget.classList.add('chat-widget--resizing');
                try {
                    sheetHandle.setPointerCapture(pointerId);
                } catch (error) {
                    // Pointer capture is a nice-to-have; document listeners below keep dragging usable.
                }

                const onPointerMove = (moveEvent) => {
                    if (moveEvent.pointerId !== pointerId) return;
                    const nextHeight = clamp(startHeight + startY - moveEvent.clientY, minHeight, maxHeight);
                    panel.style.setProperty('--chat-mobile-sheet-height', `${Math.round(nextHeight)}px`);
                };

                const stopDragging = (upEvent) => {
                    if (upEvent.pointerId !== pointerId) return;
                    widget.classList.remove('chat-widget--resizing');
                    document.removeEventListener('pointermove', onPointerMove);
                    document.removeEventListener('pointerup', stopDragging);
                    document.removeEventListener('pointercancel', stopDragging);
                    try {
                        sheetHandle.releasePointerCapture(pointerId);
                    } catch (error) {
                        // Ignore release errors from browsers that did not capture the pointer.
                    }
                };

                document.addEventListener('pointermove', onPointerMove);
                document.addEventListener('pointerup', stopDragging);
                document.addEventListener('pointercancel', stopDragging);
            });
        }

        window.addEventListener('resize', normalizeMobileSheetHeight);

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && widget.dataset.open === 'true') {
                setOpen(false);
            }
        });

        renderMessages();
        setSending(false);
    }

    async function loadChatWidget() {
        try {
            const response = await fetch(WIDGET_MARKUP_URL, { cache: 'no-cache' });
            if (!response.ok) throw new Error('Unable to load chat widget markup');

            const mount = document.createElement('div');
            mount.id = 'chat-widget-mount';
            mount.innerHTML = await response.text();
            document.body.appendChild(mount);
            initChatWidget(mount);
        } catch (error) {
            console.error('Chat widget failed to load:', error);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadChatWidget);
    } else {
        loadChatWidget();
    }
})();
