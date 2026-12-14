import { Button, SectionPanel, defineChronaPage, useModuleHost } from '@chrona/web-ui';

export default defineChronaPage(function DraftAction() {
  const host = useModuleHost();
  return <SectionPanel title="Weekly note">
    <Button type="button" onClick={() => host.offerDraftText?.('Weekly summary')}>
      {host.props.conversationId ? 'Use in conversation' : 'Use in new draft'}
    </Button>
  </SectionPanel>;
});
