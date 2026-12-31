import React from 'react';
import { Notice } from './shared/Page';

const ErrorMessage = ({ message, children }) => <Notice error>{message || children}</Notice>;

export default ErrorMessage;
