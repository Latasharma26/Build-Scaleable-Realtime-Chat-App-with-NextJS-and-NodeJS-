
"use client";

import React from 'react';
import classes from './page.module.css';
import { useSocket } from '../context/SocketProvider';

export default function Page() {
  const { sendMessage, messages } = useSocket();
  const [message, setMessage] = React.useState('');

  const handleSend = () => {
    if (!message.trim()) return;

    sendMessage(message);
    setMessage('');
  };

  return (
    <div>
      <div>
        <input
          type="text"
          className={classes['chat-input']}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Type your message here"
        />

        <button
          onClick={handleSend}
          className={classes['button']}
        >
          Send
        </button>
      </div>

      {messages.map((message, index) => (
        <li key={`${message}-${index}`}>{message}</li>
      ))}
    </div>
  );
}
