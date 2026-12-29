"use client";

import React from 'react';
import classes from './page.module.css';
import { useSocket } from '../context/SocketProvider';

export default function Page() {
  const { sendMessage, messages, senderId } = useSocket();
  const [message, setMessage] = React.useState('');
  const messagesEndRef = React.useRef<HTMLLIElement>(null);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) return;

    sendMessage(message);
    setMessage('');
  };

  return (
    <main className={classes.chat}>
      <header className={classes.header}>
        <div className={classes.avatar} aria-hidden="true">C</div>
        <div>
          <h1 className={classes.title}>Realtime Chat</h1>
          <p className={classes.subtitle}>Messages are synced live</p>
        </div>
      </header>

      <ol className={classes.messages} aria-label="Chat messages">
        {messages.map((item, index) => {
          const isOwnMessage = item.senderId === senderId;

          return (
            <li
              className={`${classes.messageRow} ${isOwnMessage ? classes.ownMessage : classes.otherMessage}`}
              key={`${item.createdAt ?? item.message}-${index}`}
            >
              <div className={classes.bubble}>
                <p className={classes.messageText}>{item.message}</p>
                {item.createdAt && (
                  <time className={classes.time} dateTime={item.createdAt}>
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </time>
                )}
              </div>
            </li>
          );
        })}
        <li className={classes.messagesEnd} ref={messagesEndRef} aria-hidden="true" />
      </ol>

      <form className={classes.composer} onSubmit={handleSend}>
        <input
          type="text"
          className={classes.input}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Type a message"
          aria-label="Type a message"
          maxLength={1000}
        />
        <button className={classes.sendButton} type="submit" disabled={!message.trim()}>
          Send
        </button>
      </form>
    </main>
  );
}
