import React, { useState, useEffect } from 'react'
import './Popular.css';
import data_product from '../Assets/data';
import Item from '../Item/Item';
import { API_BASE_URL } from '../../config';


const Popular = () => {

  const [popularProducts, setPopularProducts] = useState(data_product);
useEffect(()=>{
fetch(`${API_BASE_URL}/popularinwomen`)
.then((response) => {
  if (!response.ok) throw new Error('Failed to load popular products');
  return response.json();
})
.then((data)=>{
  if (Array.isArray(data) && data.length > 0) {
    setPopularProducts(data);
  }
})
.catch(()=>setPopularProducts(data_product));
}, [])


  return (
    <div className='popular'>
      <h1>POPULAR IN WOMEN</h1>
      <hr/>
      <div className="popular-item">
        {/* {data_product.map((item, i)=>{
            return <Item key={i} id={item.id} name={item.name} image={item.image} new_price={item.new_price} old_price={item.old_price}/>
            })}         */}
            {popularProducts.map((item, i)=>{
            return <Item key={i} id={item.id} name={item.name} image={item.image} new_price={item.new_price} old_price={item.old_price}/>
            })} 
      </div>
    </div>
  )
}

export default Popular;
