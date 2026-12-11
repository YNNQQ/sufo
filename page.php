<?php get_header(); ?>

<?php
    $front_page_id  =   get_option('page_on_front');
?>

<main class="site-main scheme-white">

    <?php if (is_front_page()):
        $object = get_posts(['post_type' => 'sufo_object', 'post_status' => 'publish', 'numberposts' => 1])[0] ?? null;
        if ($object):
            ?>
        
        <?php echo render_sections($object->post_content, $object->ID); ?>

    <?php endif; endif; ?>


</main>

<?php // outside <main>, which is its own stacking context — the notice must sit above the backdrop ?>
<?php echo sufo_checkout_notice(); ?>

<?php // the footer places the Buy bar, below the tagline it comes to rest beside ?>
<?php get_footer(null, ['object_id' => is_front_page() && !empty($object) ? $object->ID : 0]); ?>