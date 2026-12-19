import { mountWithPlugins } from '../../helpers/mount';
import { chipsOf, detailOf, detailsOf } from '../../helpers/details';
import { FrChip } from '@feral-auth/vue-components';
import DetailValue from '@/components/DetailValue.vue';

function mountValues(template) {
    return mountWithPlugins({ components: { DetailValue, FrChip }, template: `<div>${template}</div>` });
}

describe('DetailValue', () => {
    it('shows its value as text under its label', () => {
        const wrapper = mountValues('<DetailValue label="Algorithm">RS256</DetailValue>');

        expect(detailsOf(wrapper)).toEqual([['Algorithm', 'RS256']]);
    });

    it('shows nothing that can be typed into', () => {
        const wrapper = mountValues('<DetailValue label="Algorithm">RS256</DetailValue>');

        expect(wrapper.findAll('input, textarea')).toHaveLength(0);
    });

    // ARIA can't name a plain element, so the value is a group its label names
    it('is a group named by its label', () => {
        const wrapper = mountValues('<DetailValue label="Algorithm">RS256</DetailValue>');

        const group = wrapper.find('[role="group"]');
        const label = wrapper.find('label');
        expect(label.text()).toBe('Algorithm');
        expect(group.attributes('aria-labelledby')).toBe(label.attributes('id'));
        expect(group.text()).toBe('RS256');
    });

    it('gives each value on a page its own label id', () => {
        const wrapper = mountValues(
            '<DetailValue label="Key Id">key-1</DetailValue><DetailValue label="Key Name">Signing</DetailValue>');

        const ids = wrapper.findAll('label').map(label => label.attributes('id'));
        expect(ids).toHaveLength(2);
        expect(new Set(ids).size).toBe(2);
        expect(detailOf(wrapper, 'Key Name')).toBe('Signing');
    });

    // As the Expired chip marks an expiration
    it('reads a chip that marks a value apart from the value', () => {
        const wrapper = mountValues(
            '<DetailValue label="Expiration">Oct 1, 2026<fr-chip label="Expired"/></DetailValue>');

        expect(detailOf(wrapper, 'Expiration')).toBe('Oct 1, 2026');
        expect(chipsOf(wrapper, 'Expiration')).toEqual(['Expired']);
    });

    // Such as why it can't be changed
    it('says what its description says under its label, and is described by it', () => {
        const wrapper = mountValues(
            '<DetailValue label="Name" description="Every admin page needs it">admin</DetailValue>');

        const group = wrapper.find('[role="group"]');
        const description = wrapper.find(`[id="${group.attributes('aria-describedby')}"]`);
        expect(description.text()).toBe('Every admin page needs it');
        expect(detailOf(wrapper, 'Name')).toBe('admin');
    });

    it('is described by nothing when it has no description', () => {
        const wrapper = mountValues('<DetailValue label="Algorithm">RS256</DetailValue>');

        expect(wrapper.find('[role="group"]').attributes('aria-describedby')).toBeUndefined();
    });
});
