/**
 * Test helper — generates fake DetectedTerm[] data matching PRD §3.5 schema.
 * Use this to test annotation without the real API.
 */

import type { DetectedTerm } from '../src/features/annotation/commands/annotate-terms.js';

export function createMockTerms(): DetectedTerm[] {
  return [
    {
      termId: 'term-xdp',
      term: 'XDP',
      expansion: 'eXpress Data Path',
      definition:
        'A Linux kernel framework that lets programs process network packets at the earliest possible point — right when they arrive at the network card, before the OS does its normal processing.',
      inContext:
        'In this article, XDP is used to skip expensive kernel networking layers for faster gRPC calls.',
      resources: [
        { title: 'Linux kernel docs: XDP', url: 'https://docs.kernel.org/networking/xdp.html' },
        { title: 'eBPF.io: XDP tutorial', url: 'https://ebpf.io/xdp/' },
      ],
    },
    {
      termId: 'term-ebpf',
      term: 'eBPF',
      expansion: 'extended Berkeley Packet Filter',
      definition:
        'A technology that lets you run small programs inside the Linux kernel without changing the kernel itself. Originally for network filtering, now used for security, tracing, and performance.',
      inContext:
        'In this article, eBPF is the underlying technology enabling kernel-level packet processing optimizations.',
      resources: [
        { title: 'eBPF.io', url: 'https://ebpf.io/' },
        { title: 'What is eBPF?', url: 'https://ebpf.io/what-is-ebpf/' },
      ],
    },
    {
      termId: 'term-grpc',
      term: 'gRPC',
      expansion: 'Google Remote Procedure Call',
      definition:
        'A framework for calling functions on a remote server as if they were local function calls. Uses HTTP/2 and Protocol Buffers for fast, structured communication between services.',
      inContext:
        'In this article, gRPC is the communication protocol being optimized for lower latency using eBPF.',
      resources: [
        { title: 'grpc.io', url: 'https://grpc.io/' },
        { title: 'Introduction to gRPC', url: 'https://grpc.io/docs/what-is-grpc/introduction/' },
      ],
    },
  ];
}
