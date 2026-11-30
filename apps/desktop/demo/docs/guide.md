# Guide

A longer document, with enough headings for an outline.

## Getting started

Install nothing: the project is only files to look at.

## The lexer

The lexer turns text into tokens. It knows three kinds:

1. words
2. numbers
3. punctuation

## The parser

> The parser is the part nobody wants to touch.

It builds a tree from the tokens:

```ts
type Node = { kind: string; children: Node[] };
```

### Errors

An error names the line and the column it was found at.

### Recovery

After an error the parser skips to the next line and goes on.

## Sequence

```mermaid
sequenceDiagram
    Editor->>Lexer: text
    Lexer->>Parser: tokens
    Parser-->>Editor: tree
```

## Links

Back to the [readme](../README.md).
