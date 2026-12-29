
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface SocketProviderProps {
    children: React.ReactNode;
}

interface ISocketContext {
    sendMessage: (message: string) => void;
    messages: ChatMessage[];
    senderId: string | null;
}

interface ChatMessage {
    message: string;
    createdAt?: string;
    senderId?: string;
}

interface MessagePayload {
    message: string;
    createdAt?: string;
    senderId?: string;
}

interface MessageResponse {
    success: boolean;
    error?: string;
}

interface HistoryResponse {
    success: boolean;
    messages?: ChatMessage[];
    error?: string;
}

const SocketContext = React.createContext<ISocketContext | null>(null);

export const useSocket = () => {
    const state = React.useContext(SocketContext);

    if (!state) {
        throw new Error('useSocket must be used within a SocketProvider');
    }

    return state;
};

export const SocketProvider = ({ children }: SocketProviderProps) => {
    const socketRef = useRef<Socket | null>(null);
    const senderIdRef = useRef<string | null>(null);

    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [senderId, setSenderId] = useState<string | null>(null);

    // Send a new message
    const sendMessage = useCallback((msg: string): void => {
        const socket = socketRef.current;
        const trimmedMessage = msg.trim();

        if (!trimmedMessage) {
            console.error('Message cannot be empty.');
            return;
        }

        if (trimmedMessage.length > 1000) {
            console.error('Message cannot exceed 1000 characters.');
            return;
        }

        if (socket?.connected) {
            socket.emit(
                'event:message',
                { message: trimmedMessage, senderId: senderIdRef.current },
                (response: MessageResponse) => {
                    if (response.success) {
                        console.log('Message sent successfully.');
                    } else {
                        console.error('Message sending failed:', response.error);
                    }
                },
            );
        } else {
            console.error('Socket is not connected. Message was not sent.');
        }
    }, []);

    // Receive new messages
    const onMessageRec = useCallback((message: MessagePayload) => {
        console.log('From Server Msg Rec:', message);

        setMessages((prevMessages) => [...prevMessages, message]);
    }, []);

    useEffect(() => {
        const storedSenderId = sessionStorage.getItem('realtime-chat-sender-id');
        const clientSenderId = storedSenderId || crypto.randomUUID();
        sessionStorage.setItem('realtime-chat-sender-id', clientSenderId);
        senderIdRef.current = clientSenderId;
        setSenderId(clientSenderId);

        const params = new URLSearchParams(window.location.search);
        const serverPort = params.get('server');

        const SOCKET_URL = serverPort
            ? `http://localhost:${serverPort}`
            : process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:8000';

        const socket: Socket = io(SOCKET_URL);

        socketRef.current = socket;

        // Listen for new messages
        socket.on('event:message', onMessageRec);

        // Connect to backend
        socket.on('connect', () => {
            console.log(`Socket connected to ${SOCKET_URL}: ${socket.id}`);

            // Request previous messages from Redis
            socket.emit(
                'event:history',
                (response: HistoryResponse) => {
                    if (response.success && response.messages) {
                        const previousMessages = response.messages.map(
                            (item) => item,
                        );

                        setMessages(previousMessages);

                        console.log(
                            `Loaded ${previousMessages.length} previous messages.`,
                        );
                    } else {
                        console.error(
                            'Unable to load message history:',
                            response.error,
                        );
                    }
                },
            );
        });

        socket.on('connect_error', (error) => {
            console.error('Socket connection error:', error.message);
        });

        socket.on('disconnect', (reason) => {
            console.log('Socket disconnected:', reason);
        });

        return () => {
            socket.off('event:message', onMessageRec);
            socket.removeAllListeners('connect');
            socket.removeAllListeners('connect_error');
            socket.removeAllListeners('disconnect');

            socket.disconnect();

            socketRef.current = null;
        };
    }, [onMessageRec]);

    return (
        <SocketContext.Provider value={{ sendMessage, messages, senderId }}>
            {children}
        </SocketContext.Provider>
    );
};
