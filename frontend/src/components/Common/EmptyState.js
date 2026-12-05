import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';

const Box = styled.div`
  margin: 20px auto;
  max-width: 440px;
  text-align: center;
  padding: 28px 20px;
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.cardBackground};
  box-shadow: ${({ theme }) => theme.boxShadow};

  p {
    margin: 0 0 14px;
    color: ${({ theme }) => theme.colors.textMain};
    font-size: 1rem;
    line-height: 1.45;
  }
`;

const ActionLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: 10px;
  background: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.textDark};
  font-weight: 650;
  text-decoration: none;

  &:hover {
    background: ${({ theme }) => theme.colors.primaryHover};
    color: ${({ theme }) => theme.colors.textDark};
  }
`;

const ActionButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 16px;
  border: none;
  border-radius: 10px;
  background: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.textDark};
  font-weight: 650;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.primaryHover};
  }
`;

export default function EmptyState({ title, actionLabel, to, onAction }) {
  return (
    <Box>
      <p>{title}</p>
      {to ? <ActionLink to={to}>{actionLabel}</ActionLink> : null}
      {!to && onAction ? (
        <ActionButton type="button" onClick={onAction}>{actionLabel}</ActionButton>
      ) : null}
    </Box>
  );
}
