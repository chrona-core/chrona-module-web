# chrona-module-web 开发指引

修改跨仓行为前，从独立设计仓 [chrona-design/README.md](../chrona-design/README.md) 查阅相关契约。实现偏差按设计修复；用户决定变更行为时，先更新设计，再同步实现和带行为编号的测试。

编写或评审异步浏览器测试前，按[过程行为的测试粒度](../Chrona/docs/specs/README.md#51-过程行为的测试粒度)核对实际运行模式和终态前的可见行为。Chat 流式工具测试按 [Chat 行为表 §4.3](../chrona-module-chat/docs/behavior-spec.md#43-流式工具展示测试)执行。单独检出本仓时可按仓库名和路径定位同一份设计。
