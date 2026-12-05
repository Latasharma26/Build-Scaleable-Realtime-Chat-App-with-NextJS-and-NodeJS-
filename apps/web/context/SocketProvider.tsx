'use client';

import React, { useCallback, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';

interface SocketProviderProps {
    children: React.ReactNode;
}

interface ISocketContext {
    sendMessage: (message: string) => any;
    messages: string[];
}

interface MessagePayload {
    message: string;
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
    const socketRef = React.useRef<Socket | null>(null);
    const [messages, setMessages] = React.useState<string[]>([]);

    const sendMessage: ISocketContext['sendMessage'] = useCallback((msg) => {
        const socket = socketRef.current;
        if (socket?.connected) {
            socket.emit('event:message', { message: msg });
            return;
        }

        console.error('Socket is not connected. Message was not sent.');
    }, []);


    const onMessageRec = useCallback(({ message }: MessagePayload) => {
        console.log('From Server Msg Rec', { message });
        setMessages((prevMessages) => [...prevMessages, message]);
    }, []);


    useEffect(() => {
        const _socket: Socket = io('http://localhost:8000');
        _socket.on('event:message', onMessageRec);
        socketRef.current = _socket;

        _socket.on('connect', () => {
            console.log(`Socket connected: ${_socket.id}`);
        });
        _socket.on('connect_error', (error) => {
            console.error('Socket connection error:', error.message);
        });

        return () => {
            _socket.disconnect();
            _socket.off('event:message', onMessageRec);
            socketRef.current = null;
        };
    }, []);

    return (
        <SocketContext.Provider value={{ sendMessage , messages}}>
            {children}
        </SocketContext.Provider>
    );
};